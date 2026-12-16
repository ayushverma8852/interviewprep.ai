import abc
import asyncio
import json
import logging
import math
import re
import uuid
from weakref import WeakKeyDictionary
import httpx
from typing import List, Dict, Any, Optional, Tuple
from app.config.settings import settings, is_valid_api_key
from app.models.question import QuestionItem
from app.models.evaluation import EvaluationResponse
from app.models.mcq import McqQuestionItem
from app.services.rubric import (
    RUBRIC_WEIGHTS,
    build_empty_evaluation_payload,
    clamp_score,
    compute_weighted_score,
    ensure_str_list,
    extract_json_payload,
    is_empty_answer,
    is_similar_question,
    reconcile_concepts,
)

logger = logging.getLogger("ai_service.provider")


class AIProviderConfigurationError(ValueError):
    """Raised when the configured AI provider is missing required credentials."""


class AIProviderAuthError(RuntimeError):
    """Raised when the upstream AI provider rejects authentication (401/403)."""


class AIProviderRateLimitError(RuntimeError):
    """Raised when the upstream AI provider enforces rate limiting (429)."""

    def __init__(
        self,
        message: str,
        retry_after: Optional[float] = None,
        error_code: Optional[str] = None,
        status_code: int = 429,
        limit_scope: str = "rate_limit",
    ):
        super().__init__(message)
        self.retry_after = retry_after
        self.error_code = error_code
        self.status_code = status_code
        self.limit_scope = limit_scope


class AIProviderError(RuntimeError):
    """Raised when the upstream AI provider fails, times out, or returns invalid output."""


class AIProviderTimeoutError(AIProviderError):
    """Raised when the upstream AI provider exceeds the configured request timeout."""


TECHNOLOGY_TOPIC_MAP: Dict[str, List[str]] = {
    "java": [
        "OOP & Polymorphism",
        "Collections & HashMap Internals",
        "JVM Memory & Garbage Collection",
        "Exception Handling",
        "Multithreading & Concurrency",
        "Streams & Generics",
    ],
    "python": [
        "Data Model & Mutability",
        "Functions, Closures & Decorators",
        "Iterators & Generators",
        "Concurrency & GIL",
        "Memory Management & Scoping",
        "Asyncio & Error Handling",
    ],
    "javascript": [
        "Event Loop & Microtasks",
        "Closures & Lexical Scope",
        "Prototypes & Inheritance",
        "Promises & Async/Await",
        "Memory Leaks & Garbage Collection",
        "ES6+ Modules & Immutability",
    ],
    "react": [
        "State, Props & Immutability",
        "Hooks & Dependency Arrays",
        "Virtual DOM & Fiber Reconciliation",
        "Performance Memoization",
        "Context & State Architecture",
        "Concurrent Rendering & Error Boundaries",
    ],
    "sql": [
        "Relational Joins & NULL Semantics",
        "Indexing & B-Tree Internals",
        "ACID & Transaction Isolation",
        "Aggregations & Window Functions",
        "Query Optimization & EXPLAIN",
        "Schema Normalization & Constraints",
    ],
    "c": [
        "Pointers & Pointer Arithmetic",
        "Dynamic Memory Allocation (malloc/free)",
        "Structs, Unions & Alignment",
        "Storage Classes & Linkage",
        "Preprocessor Macros & Bitwise Ops",
    ],
    "c++": [
        "RAII, Smart Pointers & Move Semantics",
        "Virtual Functions & vtable",
        "STL Containers & Iterators",
        "Templates & Constexpr",
        "Concurrency & Memory Order",
    ],
    "dsa": [
        "Arrays, Hashing & Two Pointers",
        "Trees, BST & Heaps",
        "Graphs, BFS/DFS & Shortest Paths",
        "Dynamic Programming & Memoization",
        "Time & Space Complexity Analysis",
    ],
    "dbms": [
        "Normal Forms (1NF, 2NF, 3NF, BCNF)",
        "ACID Properties & Recovery",
        "B+ Trees & Hashing Indexes",
        "Concurrency Control & Deadlocks",
        "Relational Algebra & Joins",
    ],
    "operating systems": [
        "Processes, Threads & Scheduling",
        "Synchronization, Mutexes & Semaphores",
        "Deadlock Prevention & Detection",
        "Virtual Memory, Paging & TLB",
        "File Systems & System Calls",
    ],
    "computer networks": [
        "OSI & TCP/IP Layers",
        "TCP Handshake, Flow & Congestion Control",
        "HTTP/HTTPS, TLS & DNS",
        "IP Subnetting, NAT & Routing",
        "Sockets, Latency & Load Balancing",
    ],
    "spring boot": [
        "Dependency Injection & Bean Scopes",
        "Spring MVC & REST Controllers",
        "Spring Security & JWT Filters",
        "Spring Data JPA & N+1 Queries",
        "Transactions & Exception Handling",
    ],
}


# Seed Knowledge Base for Realistic Mock Mode (development/testing only)
PRELOADED_QUESTIONS: Dict[str, Dict[str, List[Dict[str, Any]]]] = {
    "Java": {
        "Beginner": [
            {
                "topic": "OOP Principles & Method Overriding",
                "questionText": "Explain the four pillars of OOP in Java. How does method overriding differ from method overloading?",
                "expectedConcepts": ["encapsulation", "inheritance", "polymorphism", "abstraction", "compile-time", "runtime", "signature"],
                "sampleIdealAnswer": "The four pillars of Java OOP are Encapsulation, Inheritance, Polymorphism, and Abstraction. Method overloading happens at compile time within the same class using the same method name with different parameter lists, whereas method overriding happens at runtime when a subclass redefines an inherited method with the exact same signature.",
            },
            {
                "topic": "Java Memory Management (Heap vs Stack)",
                "questionText": "What is the difference between Heap memory and Stack memory in Java? How are object references stored?",
                "expectedConcepts": ["stack", "heap", "primitives", "references", "garbage collection", "stack frame"],
                "sampleIdealAnswer": "Stack memory stores local primitive variables, method call frames, and references pointing to heap objects, and is freed automatically when a method returns. Heap memory stores all objects instantiated with 'new' and is managed by the Garbage Collector.",
            },
            {
                "topic": "String Immutability & String Pool",
                "questionText": "Why is the String class immutable in Java, and how does the String Constant Pool work?",
                "expectedConcepts": ["immutable", "string pool", "thread-safe", "hashcode", "stringbuilder", "caching"],
                "sampleIdealAnswer": "String is immutable in Java for security, thread safety, and safe hashCode caching in collections. String literals are interned in the String Constant Pool so identical literals share the same reference, whereas StringBuilder is used for mutable concatenation in loops.",
            },
        ],
        "Intermediate": [
            {
                "topic": "HashMap Internal Architecture & Hash Collisions",
                "questionText": "How does Java HashMap work internally? What happens during a hash collision and what change was introduced in Java 8?",
                "expectedConcepts": ["hashcode", "equals", "bucket", "collision", "linked list", "red-black tree", "treeify"],
                "sampleIdealAnswer": "HashMap stores entries in an array of buckets indexed via key.hashCode(). Collisions chain nodes in a linked list, and in Java 8+ a bucket converts to a balanced Red-Black Tree once it reaches TREEIFY_THRESHOLD (8) and table capacity is at least 64, improving worst-case lookup from O(n) to O(log n).",
            },
            {
                "topic": "Concurrency (volatile vs synchronized)",
                "questionText": "Explain the difference between the volatile keyword and synchronized blocks in Java. What visibility problem do they solve?",
                "expectedConcepts": ["volatile", "synchronized", "visibility", "atomicity", "happens-before", "monitor lock"],
                "sampleIdealAnswer": "volatile guarantees cross-thread visibility by preventing threads from caching a variable locally without establishing mutual exclusion, so compound operations like count++ remain unsafe. synchronized acquires a monitor lock, guaranteeing both atomicity and happens-before memory visibility.",
            },
            {
                "topic": "Exception Handling & Try-With-Resources",
                "questionText": "What is the difference between checked and unchecked exceptions in Java, and how does try-with-resources prevent resource leaks?",
                "expectedConcepts": ["checked", "unchecked", "runtimeexception", "autocloseable", "finally", "suppressed exceptions"],
                "sampleIdealAnswer": "Checked exceptions inherit from Exception (excluding RuntimeException) and must be declared or caught at compile time, while unchecked exceptions extend RuntimeException. try-with-resources automatically closes any resource implementing AutoCloseable in reverse declaration order, even if an exception occurs.",
            },
        ],
        "Advanced": [
            {
                "topic": "JVM Garbage Collection Tuning & G1GC",
                "questionText": "Describe JVM Garbage Collection generations (Eden, Survivor, Old) and explain how G1GC minimizes stop-the-world pauses.",
                "expectedConcepts": ["young generation", "eden", "survivor", "old generation", "g1gc", "stop-the-world", "regions"],
                "sampleIdealAnswer": "Objects are allocated in Eden, survive minor collections into Survivor spaces, and promote to Tenured/Old Generation. G1GC partitions the heap into equal-sized regions, tracks live-data ratios concurrently, and prioritizes collecting garbage-heavy regions first to meet target pause-time goals.",
            },
            {
                "topic": "CompletableFuture & ThreadPoolExecutor",
                "questionText": "How does ThreadPoolExecutor manage core threads, queues, and rejection policies, and when would you choose CompletableFuture over Future?",
                "expectedConcepts": ["corepoolsize", "maxpoolsize", "blockingqueue", "rejectedexecutionhandler", "completablefuture", "non-blocking"],
                "sampleIdealAnswer": "ThreadPoolExecutor spawns up to corePoolSize threads, enqueues extra tasks in a BlockingQueue, scales up to maximumPoolSize only when the queue fills, and triggers a RejectedExecutionHandler when saturated. CompletableFuture supports non-blocking callback chaining (thenApply/thenCompose) and exception recovery without blocking on get().",
            },
        ],
    },
    "Python": {
        "Beginner": [
            {
                "topic": "Mutability & Argument Passing",
                "questionText": "Explain the difference between mutable and immutable data types in Python with examples. How does Python pass arguments to functions?",
                "expectedConcepts": ["mutable", "immutable", "list", "tuple", "dict", "object reference", "in-place"],
                "sampleIdealAnswer": "Mutable types like list, dict, and set can be modified in-place, whereas immutable types like int, str, and tuple cannot change after creation. Python passes object references by value: mutating a passed list affects the caller, while rebinding the parameter name only changes the local reference.",
            },
            {
                "topic": "List vs Tuple & Dictionary Hashing",
                "questionText": "How do Python lists differ from tuples in terms of mutability, memory, and dictionary keys?",
                "expectedConcepts": ["mutable", "immutable", "hashable", "dictionary key", "memory", "tuple"],
                "sampleIdealAnswer": "Lists are mutable, dynamically resized arrays that are unhashable and cannot serve as dictionary keys. Tuples are fixed-size immutable sequences that consume less memory and are hashable when all their elements are hashable.",
            },
        ],
        "Intermediate": [
            {
                "topic": "Decorators & Closures",
                "questionText": "How do Python decorators work under the hood? Explain how closures and functools.wraps are used when creating decorators.",
                "expectedConcepts": ["decorator", "closure", "higher-order function", "functools.wraps", "wrapper", "args", "kwargs"],
                "sampleIdealAnswer": "A decorator is a callable that takes a function and returns a wrapper function that closes over the original function. Using @functools.wraps(func) copies metadata such as __name__ and __doc__ from the wrapped function to the wrapper.",
            },
            {
                "topic": "Global Interpreter Lock (GIL)",
                "questionText": "What is the Python Global Interpreter Lock (GIL)? How does it affect CPU-bound vs I/O-bound concurrency?",
                "expectedConcepts": ["gil", "cpython", "mutex", "cpu-bound", "io-bound", "threading", "multiprocessing"],
                "sampleIdealAnswer": "The GIL is a mutex in CPython ensuring only one thread executes Python bytecode at a time. Threading works well for I/O-bound tasks because the GIL is released during I/O waits, whereas CPU-bound parallelism requires multiprocessing or native extensions.",
            },
            {
                "topic": "Generators & Lazy Evaluation",
                "questionText": "How do generators and the yield keyword work in Python, and why are they more memory-efficient than returning a full list?",
                "expectedConcepts": ["yield", "iterator", "lazy evaluation", "memory", "state", "stopiteration"],
                "sampleIdealAnswer": "A generator function suspends execution at each yield statement, preserving its local frame and yielding one item on demand rather than materializing the entire sequence in memory.",
            },
        ],
        "Advanced": [
            {
                "topic": "Metaclasses & Descriptors",
                "questionText": "What are descriptors and metaclasses in Python? How do __get__ and __new__ operate during attribute lookup and class creation?",
                "expectedConcepts": ["descriptor", "metaclass", "__get__", "__set__", "__new__", "type", "attribute lookup"],
                "sampleIdealAnswer": "Descriptors implement __get__, __set__, or __delete__ to customize attribute access (powering @property and ORM fields). Metaclasses inherit from type and override __new__ or __init__ to customize class creation itself.",
            },
        ],
    },
    "JavaScript": {
        "Beginner": [
            {
                "topic": "Closures & Lexical Scope",
                "questionText": "What is a closure in JavaScript, and what practical problem does it solve?",
                "expectedConcepts": ["closure", "lexical scope", "outer function", "private state", "callback"],
                "sampleIdealAnswer": "A closure is formed when an inner function retains access to variables from its outer lexical scope even after the outer function has finished executing. Closures are commonly used for data encapsulation, factory functions, and preserving state in callbacks.",
            },
            {
                "topic": "var, let, and const & Hoisting",
                "questionText": "How do var, let, and const differ in JavaScript scoping, hoisting, and the Temporal Dead Zone?",
                "expectedConcepts": ["function scope", "block scope", "hoisting", "temporal dead zone", "reassignment"],
                "sampleIdealAnswer": "var is function-scoped and hoisted with an initial value of undefined. let and const are block-scoped and hoisted without initialization into the Temporal Dead Zone until their declaration executes; const additionally disallows variable reassignment.",
            },
        ],
        "Intermediate": [
            {
                "topic": "Event Loop, Microtasks & Macrotasks",
                "questionText": "Explain how the JavaScript Event Loop schedules Call Stack execution, Microtasks, and Macrotasks.",
                "expectedConcepts": ["call stack", "microtask queue", "macrotask", "promise", "settimeout", "event loop"],
                "sampleIdealAnswer": "JavaScript executes synchronous code on the Call Stack. Once the stack clears, the Event Loop drains the entire Microtask Queue (Promise callbacks, queueMicrotask) before picking the next task from the Macrotask Queue (setTimeout, I/O events).",
            },
            {
                "topic": "Prototypal Inheritance & this Binding",
                "questionText": "How does prototypal inheritance work in JavaScript, and how is the value of 'this' determined inside regular vs arrow functions?",
                "expectedConcepts": ["prototype chain", "__proto__", "this", "arrow function", "lexical", "call/apply/bind"],
                "sampleIdealAnswer": "Objects delegate property lookups along their prototype chain (__proto__) up to Object.prototype. Regular functions bind 'this' dynamically by call site (or explicitly via call/apply/bind), whereas arrow functions capture 'this' lexically from their enclosing scope.",
            },
        ],
        "Advanced": [
            {
                "topic": "Memory Leaks & Garbage Collection",
                "questionText": "How does mark-and-sweep garbage collection work in V8, and what common patterns cause memory leaks in single-page JavaScript apps?",
                "expectedConcepts": ["mark-and-sweep", "reachability", "detached dom", "timers", "closures", "weakmap"],
                "sampleIdealAnswer": "V8's mark-and-sweep collector traverses reachable references from GC roots and reclaims unreachable heap objects. Memory leaks typically occur from unremoved event listeners, forgotten intervals, global caches, or closures holding detached DOM nodes; WeakMap/WeakSet help avoid retaining keys.",
            },
        ],
    },
    "React": {
        "Beginner": [
            {
                "topic": "State vs Props & Immutability",
                "questionText": "What is the difference between props and state in React? Why should you never mutate state directly?",
                "expectedConcepts": ["props", "state", "immutability", "re-render", "usestate", "unidirectional"],
                "sampleIdealAnswer": "Props are read-only inputs passed from parent components, while state is component-owned mutable data managed via hooks like useState. Direct mutation fails to update object references, causing React's shallow comparison to skip re-rendering.",
            },
            {
                "topic": "Controlled vs Uncontrolled Components",
                "questionText": "What is the difference between controlled and uncontrolled form components in React, and when would you use each?",
                "expectedConcepts": ["controlled", "uncontrolled", "state", "useref", "onchange", "single source of truth"],
                "sampleIdealAnswer": "Controlled components store form input values in React state and update via onChange handlers, making validation and conditional UI straightforward. Uncontrolled components let the DOM hold the value and read it via useRef, useful for simple forms or file inputs.",
            },
        ],
        "Intermediate": [
            {
                "topic": "Virtual DOM & Reconciliation (Fiber)",
                "questionText": "How does React's Virtual DOM and Fiber reconciliation work? Why are stable keys required when rendering lists?",
                "expectedConcepts": ["virtual dom", "reconciliation", "fiber", "diffing", "keys", "batching"],
                "sampleIdealAnswer": "React compares the previous and next Virtual DOM trees using Fiber heuristics to compute minimal DOM mutations. Stable keys uniquely identify list items across renders so React preserves component state instead of mismatching reordered elements (as index keys do).",
            },
            {
                "topic": "useEffect Hook & Stale Closures",
                "questionText": "Explain the purpose of the useEffect dependency array and cleanup function. How do stale closures occur?",
                "expectedConcepts": ["useeffect", "dependency array", "cleanup", "stale closure", "abortcontroller", "unmount"],
                "sampleIdealAnswer": "The dependency array tells React when to re-run an effect. Omitting reactive values leaves the callback capturing outdated variables from an earlier render (stale closure). Returning a cleanup function cancels timers, subscriptions, or fetch requests via AbortController before re-runs and unmount.",
            },
        ],
        "Advanced": [
            {
                "topic": "React 18 Concurrent Features & Server Components",
                "questionText": "Explain React 18 Concurrent features (useTransition, useDeferredValue) and compare React Server Components with traditional SSR.",
                "expectedConcepts": ["concurrent", "usetransition", "usedeferredvalue", "server components", "zero bundle", "streaming"],
                "sampleIdealAnswer": "Concurrent rendering lets React interrupt non-urgent state transitions (marked with useTransition) so typing or clicks remain responsive. React Server Components render solely on the server without shipping component JavaScript to the client bundle, unlike SSR which hydrates components client-side.",
            },
        ],
    },
    "SQL": {
        "Beginner": [
            {
                "topic": "Joins (Inner, Left, Right, Full)",
                "questionText": "Explain the differences between INNER JOIN, LEFT JOIN, RIGHT JOIN, and FULL OUTER JOIN. When do NULL values appear?",
                "expectedConcepts": ["inner join", "left join", "right join", "full outer join", "null", "matching rows"],
                "sampleIdealAnswer": "INNER JOIN returns only rows with matches in both tables. LEFT JOIN keeps all rows from the left table and fills unmatched right columns with NULL; RIGHT JOIN does the inverse. FULL OUTER JOIN preserves all rows from both tables with NULLs where matches do not exist.",
            },
            {
                "topic": "WHERE vs HAVING & GROUP BY",
                "questionText": "What is the difference between WHERE and HAVING clauses in SQL, and in what order are they evaluated?",
                "expectedConcepts": ["where", "having", "group by", "aggregate", "row-level", "execution order"],
                "sampleIdealAnswer": "WHERE filters individual rows before grouping occurs and cannot reference aggregate functions. HAVING filters grouped buckets after GROUP BY and aggregates (such as COUNT or SUM) have been computed.",
            },
        ],
        "Intermediate": [
            {
                "topic": "Database Indexing & B-Trees",
                "questionText": "How do database indexes work? What is the difference between Clustered and Non-Clustered indexes, and what is the trade-off with writes?",
                "expectedConcepts": ["index", "b-tree", "clustered", "non-clustered", "write overhead", "lookup"],
                "sampleIdealAnswer": "Indexes organize search keys in balanced B+ Trees for O(log n) lookups. A clustered index determines the physical storage order of table rows (one per table), whereas non-clustered indexes store sorted keys plus row pointers. Indexes speed up reads at the cost of slower INSERT/UPDATE/DELETE writes and extra disk space.",
            },
            {
                "topic": "ACID Properties & Transaction Isolation",
                "questionText": "Explain ACID properties in relational databases and describe the four standard transaction isolation levels.",
                "expectedConcepts": ["atomicity", "consistency", "isolation", "durability", "read committed", "repeatable read", "serializable"],
                "sampleIdealAnswer": "ACID guarantees Atomicity (all-or-nothing rollback), Consistency (constraints preserved), Isolation (concurrent transaction separation), and Durability (committed writes survive crashes). Isolation levels—Read Uncommitted, Read Committed, Repeatable Read, and Serializable—trade concurrency for protection against dirty, non-repeatable, and phantom reads.",
            },
        ],
        "Advanced": [
            {
                "topic": "Window Functions & Query Optimization",
                "questionText": "How do SQL Window Functions (ROW_NUMBER, RANK, DENSE_RANK) differ from GROUP BY, and how do you diagnose slow queries with EXPLAIN ANALYZE?",
                "expectedConcepts": ["window function", "over", "partition by", "row_number", "rank", "explain analyze", "sequential scan"],
                "sampleIdealAnswer": "Window functions compute rankings or running aggregates over a partition via OVER(...) without collapsing rows like GROUP BY. EXPLAIN ANALYZE executes the query and reports actual row estimates, join strategies, and whether slow sequential scans occurred instead of index scans.",
            },
        ],
    },
    "HR": {
        "Beginner": [
            {
                "topic": "Self Introduction & Career Motivation",
                "questionText": "Tell me about your technical background and what motivated you to pursue software engineering.",
                "expectedConcepts": ["projects", "skills", "problem solving", "motivation", "learning"],
                "sampleIdealAnswer": "Present a concise arc covering your current skills and degree focus, one or two hands-on engineering projects and what you learned from them, and how your goals align with solving real engineering problems.",
            },
        ],
        "Intermediate": [
            {
                "topic": "Conflict Resolution (STAR Method)",
                "questionText": "Describe a disagreement you had with a teammate regarding a technical design choice. How did you resolve it?",
                "expectedConcepts": ["situation", "task", "action", "result", "communication", "trade-offs", "data"],
                "sampleIdealAnswer": "Use the STAR framework: outline the Situation and shared Task, explain the Action (listening objectively, comparing trade-offs or prototyping both options with metrics), and share the measurable Result and team alignment.",
            },
        ],
        "Advanced": [
            {
                "topic": "Handling Failure & Pressure",
                "questionText": "Tell me about a time when a project deadline was at risk or an unexpected bug reached production. How did you handle it?",
                "expectedConcepts": ["ownership", "communication", "root cause", "mitigation", "post-mortem"],
                "sampleIdealAnswer": "Show ownership and calm execution: communicate impact early to stakeholders, isolate the root cause, ship a safe mitigation/rollback, and follow up with a blameless post-mortem and automated regression check.",
            },
        ],
    },
}


def _find_tech_key(technology: str) -> Optional[str]:
    low = technology.strip().lower()
    for key in PRELOADED_QUESTIONS:
        if key.lower() == low:
            return key
    return None


def _topic_guidance_for(technology: str) -> str:
    low = technology.strip().lower()
    topics = TECHNOLOGY_TOPIC_MAP.get(low)
    if topics:
        return f"Distribute questions across core {technology} domains such as: {', '.join(topics)}."
    return (
        f"Cover diverse core concepts, internal mechanics, error handling, and real-world usage "
        f"strictly within {technology}."
    )


class BaseAIProvider(abc.ABC):
    @abc.abstractmethod
    async def generate_questions(
        self,
        technology: str,
        difficulty: str,
        interview_type: str,
        number_of_questions: int,
        weak_topics: Optional[List[str]] = None,
        avoid_questions: Optional[List[str]] = None,
    ) -> List[QuestionItem]:
        pass

    @abc.abstractmethod
    async def generate_mcqs(
        self,
        subject: str,
        difficulty: str,
        number_of_questions: int,
        topic: Optional[str] = None,
        avoid_questions: Optional[List[str]] = None,
    ) -> List[McqQuestionItem]:
        pass

    @abc.abstractmethod
    async def evaluate_answer(
        self,
        question: str,
        expected_concepts: List[str],
        student_answer: str,
        technology: str,
        difficulty: str = "Intermediate",
    ) -> EvaluationResponse:
        pass

    async def evaluate_batch(
        self,
        items: List[Dict[str, Any]],
        technology: str,
        difficulty: str = "Intermediate",
    ) -> Tuple[List[EvaluationResponse], int]:
        results: List[EvaluationResponse] = []
        ai_calls = 0
        for item in items:
            ans = item.get("studentAnswer", "")
            res = await self.evaluate_answer(
                question=item["question"],
                expected_concepts=item.get("expectedConcepts") or [],
                student_answer=ans,
                technology=technology,
                difficulty=item.get("difficulty") or difficulty,
            )
            if not is_empty_answer(ans):
                ai_calls += 1
            results.append(res)
        return results, ai_calls


class MockAIProvider(BaseAIProvider):
    """
    Transparent, deterministic rule-based evaluation engine and question generator
    for development/testing when AI_PROVIDER=mock.
    Uses the identical 5-pillar scoring rubric (40/20/20/10/10) as live providers.
    """

    async def generate_questions(
        self,
        technology: str,
        difficulty: str,
        interview_type: str,
        number_of_questions: int,
        weak_topics: Optional[List[str]] = None,
        avoid_questions: Optional[List[str]] = None,
    ) -> List[QuestionItem]:
        tech_key = _find_tech_key(technology) or "Java"
        diff_key = difficulty if difficulty in ["Beginner", "Intermediate", "Advanced"] else "Intermediate"
        avoid_list = list(avoid_questions or [])

        pool: List[Dict[str, Any]] = []
        if interview_type.strip().lower() == "hr":
            pool.extend(PRELOADED_QUESTIONS.get("HR", {}).get(diff_key, []))
            for d in ["Intermediate", "Beginner", "Advanced"]:
                if d != diff_key:
                    pool.extend(PRELOADED_QUESTIONS.get("HR", {}).get(d, []))
        elif interview_type.strip().lower() == "mixed":
            tech_pool = list(PRELOADED_QUESTIONS.get(tech_key, {}).get(diff_key, []))
            for d in ["Intermediate", "Beginner", "Advanced"]:
                if d != diff_key:
                    tech_pool.extend(PRELOADED_QUESTIONS.get(tech_key, {}).get(d, []))
            hr_pool = list(PRELOADED_QUESTIONS.get("HR", {}).get(diff_key, []))
            for d in ["Intermediate", "Beginner", "Advanced"]:
                if d != diff_key:
                    hr_pool.extend(PRELOADED_QUESTIONS.get("HR", {}).get(d, []))
            # Interleave technical and HR questions
            max_len = max(len(tech_pool), len(hr_pool))
            for i in range(max_len):
                if i < len(tech_pool):
                    pool.append(tech_pool[i])
                if i < len(hr_pool):
                    pool.append(hr_pool[i])
        else:
            # Strict single-technology Technical pool (never mixes in unrelated technologies)
            pool.extend(PRELOADED_QUESTIONS.get(tech_key, {}).get(diff_key, []))
            for d in ["Intermediate", "Beginner", "Advanced"]:
                if d != diff_key:
                    pool.extend(PRELOADED_QUESTIONS.get(tech_key, {}).get(d, []))

        # Prioritize weak topics if provided
        if weak_topics:
            weak_lower = [w.lower() for w in weak_topics if w.strip()]
            pool.sort(
                key=lambda q: 0
                if any(w in q["topic"].lower() or w in q["questionText"].lower() for w in weak_lower)
                else 1
            )

        items: List[QuestionItem] = []
        seen_texts = list(avoid_list)
        for idx, q in enumerate(pool):
            q_text = q["questionText"]
            if is_similar_question(q_text, seen_texts):
                continue
            seen_texts.append(q_text)
            items.append(
                QuestionItem.model_validate(
                    {
                        "questionId": f"q-{tech_key.lower()[:3]}-{idx + 1}-{uuid.uuid4().hex[:6]}",
                        "questionText": q_text,
                        "topic": q["topic"],
                        "difficulty": diff_key,
                        "expectedConcepts": q.get("expectedConcepts", []),
                        "sampleIdealAnswer": q.get("sampleIdealAnswer", ""),
                    }
                )
            )
            if len(items) >= number_of_questions:
                break

        return items

    async def evaluate_answer(
        self,
        question: str,
        expected_concepts: List[str],
        student_answer: str,
        technology: str,
        difficulty: str = "Intermediate",
    ) -> EvaluationResponse:
        if is_empty_answer(student_answer):
            return EvaluationResponse.model_validate(
                build_empty_evaluation_payload(
                    question=question,
                    expected_concepts=expected_concepts,
                    technology=technology,
                    provider_name="mock",
                )
            )

        answer = student_answer.strip()
        lower_ans = answer.lower()
        words = answer.split()
        word_count = len(words)

        matched: List[str] = []
        missed: List[str] = []
        for c in ensure_str_list(expected_concepts):
            c_low = c.lower()
            tokens = [t for t in c_low.split() if len(t) > 3]
            if c_low in lower_ans or (tokens and any(t in lower_ans for t in tokens)):
                matched.append(c)
            else:
                missed.append(c)

        question_tokens = {w.strip("?,.:;()[]") for w in question.lower().split() if len(w.strip("?,.:;()[]")) > 3}
        tech_token = technology.strip().lower()
        q_overlap = sum(1 for t in question_tokens if t in lower_ans)
        tech_mentioned = bool(tech_token and tech_token in lower_ans)

        ratio = (len(matched) / len(expected_concepts)) if expected_concepts else (0.75 if q_overlap >= 2 else 0.25)

        # Relevance (0-100): strictly low when neither concepts nor question/tech terms appear
        if len(matched) == 0 and q_overlap == 0 and not tech_mentioned:
            relevance = 15
        elif len(matched) == 0 and q_overlap == 1 and not tech_mentioned:
            relevance = 35
        else:
            relevance = min(100, 50 + int(ratio * 40) + min(10, q_overlap * 5))

        # Correctness (0-100): derived from concept alignment without rewarding verbosity
        correctness = min(100, max(15, int(ratio * 90) + (10 if ratio >= 0.6 else 0)))

        # Completeness (0-100): concept coverage weighted heavily; concise accurate answers aren't heavily penalized
        if expected_concepts:
            completeness = min(100, int(ratio * 95) + (5 if word_count >= 15 and ratio >= 0.5 else 0))
        else:
            completeness = 70 if word_count >= 15 else 45

        # Clarity (0-100): structured concise communication
        sentence_count = max(1, answer.count(".") + answer.count("\n") + 1)
        clarity = 80 if word_count >= 12 and sentence_count >= 2 else (65 if word_count >= 8 else 45)

        # Practical understanding (0-100): checks for example/trade-off indicators
        example_markers = ("example", "for instance", "such as", "e.g.", "o(", "trade-off", "because", "when ")
        has_example = any(m in lower_ans for m in example_markers)
        practical = min(100, (80 if has_example else 55) if ratio >= 0.4 else 30)

        composite, adj_correctness, adj_completeness = compute_weighted_score(
            correctness=correctness,
            relevance=relevance,
            completeness=completeness,
            clarity=clarity,
            practical_understanding=practical,
        )

        strengths: List[str] = []
        if matched:
            strengths.append(f"Addressed key expected concepts: {', '.join(matched[:4])}.")
        if has_example and relevance > 40:
            strengths.append("Included practical reasoning or example context.")
        if not strengths and relevance > 20:
            strengths.append("Attempted to respond within the question domain.")

        weaknesses: List[str] = []
        if relevance <= 20:
            weaknesses.append("The answer does not address the question or expected technology domain.")
        if missed:
            weaknesses.append(f"Missed important concepts: {', '.join(missed[:4])}.")
        if word_count < 12 and relevance > 20:
            weaknesses.append("Explanation is brief and lacks mechanism details.")

        improvements: List[str] = []
        if missed:
            improvements.append(f"Explicitly explain these omitted concepts in {technology}: {', '.join(missed[:3])}.")
        if not has_example:
            improvements.append("Add one concise practical example or edge case to show applied understanding.")
        if not improvements:
            improvements.append(f"Compare trade-offs and performance characteristics relevant to {technology}.")

        concept_list_str = ", ".join(ensure_str_list(expected_concepts)[:4]) or "the core mechanism"
        model_answer = (
            f"A strong {technology} ({difficulty}) answer clearly defines the concept, explains how "
            f"{concept_list_str} operate under the hood, and gives a brief real-world example."
        )
        why_better = (
            f"The suggested answer directly covers {concept_list_str} in a logical structure with a practical example"
            + (f", whereas your response omitted {', '.join(missed[:2])}." if missed else ".")
        )
        explanation = (
            f"Composite score {composite}/100 (Correctness {adj_correctness}% × 40%, "
            f"Relevance {relevance}% × 20%, Completeness {adj_completeness}% × 20%, "
            f"Clarity {clarity}% × 10%, Practical {practical}% × 10%). "
            f"Matched {len(matched)} of {len(expected_concepts)} expected concept(s)."
        )

        return EvaluationResponse.model_validate(
            {
                "score": composite,
                "correctness": adj_correctness,
                "relevance": relevance,
                "completeness": adj_completeness,
                "clarity": clarity,
                "practicalUnderstanding": practical,
                "strengths": strengths,
                "weaknesses": weaknesses,
                "missingConcepts": missed,
                "missedConcepts": missed,
                "matchedConcepts": matched,
                "incorrectConcepts": [],
                "improvements": improvements,
                "improvementSuggestions": improvements,
                "modelAnswer": model_answer,
                "whySuggestedAnswerIsBetter": why_better,
                "explanation": explanation,
                "rubricWeights": RUBRIC_WEIGHTS,
                "provider": "mock",
            }
        )

    async def evaluate_batch(
        self,
        items: List[Dict[str, Any]],
        technology: str,
        difficulty: str = "Intermediate",
    ) -> Tuple[List[EvaluationResponse], int]:
        results = []
        for item in items:
            results.append(
                await self.evaluate_answer(
                    question=item["question"],
                    expected_concepts=item.get("expectedConcepts") or [],
                    student_answer=item.get("studentAnswer", ""),
                    technology=technology,
                    difficulty=item.get("difficulty") or difficulty,
                )
            )
        return results, 0

    async def generate_mcqs(
        self,
        subject: str,
        difficulty: str,
        number_of_questions: int,
        topic: Optional[str] = None,
        avoid_questions: Optional[List[str]] = None,
    ) -> List[McqQuestionItem]:
        topics = TECHNOLOGY_TOPIC_MAP.get(subject.lower().strip(), [f"{subject} Core Concepts", f"{subject} Architecture", f"{subject} Edge Cases", f"{subject} Performance", f"{subject} Best Practices"])
        chosen_topic = (topic or "").strip() or topics[0]
        diff = difficulty if difficulty in ["Beginner", "Intermediate", "Advanced"] else "Intermediate"
        avoid_set = list(avoid_questions or [])

        templates = [
            (
                f"In {subject} ({diff}), which mechanism primarily ensures deterministic behavior when working with {chosen_topic}?",
                f"Strict adherence to {chosen_topic} invariant contracts and bounded resource cleanup",
                f"Unbounded global state mutation without synchronization",
                f"Skipping runtime validation checks at module boundaries",
                f"Implicit fallback to unindexed linear scans",
                "A",
                f"Option A is correct because sound {chosen_topic} practices preserve invariant contracts and predictable resource lifecycles in {subject}.",
                chosen_topic,
            ),
            (
                f"Which pitfall most commonly degrades correctness or throughput in {subject} systems focused on {topics[1 % len(topics)]}?",
                "Using immutable value objects for shared read-heavy data",
                "Introducing subtle state sharing or O(N^2) bottlenecks inside critical paths",
                "Validating schema constraints before committing updates",
                "Keeping helper functions small and single-purpose",
                "B",
                f"Option B is correct because unintended shared state or quadratic work inside {topics[1 % len(topics)]} creates concurrency bugs and latency spikes.",
                topics[1 % len(topics)],
            ),
            (
                f"When designing a {diff.lower()}-tier {subject} component around {topics[2 % len(topics)]}, which approach is recommended?",
                "Suppressing error conditions and returning silent null placeholders",
                "Coupling presentation logic directly into low-level storage drivers",
                f"Separating clear abstractions, enforcing boundary validation, and profiling {topics[2 % len(topics)]}",
                "Duplicating identical control-flow logic across modules",
                "C",
                f"Option C is correct because clean boundaries, explicit validation, and measurement ensure maintainable {subject} design.",
                topics[2 % len(topics)],
            ),
            (
                f"How does {subject} handle edge cases involving {topics[3 % len(topics)]} under {diff} workloads?",
                "By ignoring memory barriers during concurrent reads",
                "By disabling exception propagation across layers",
                "By guaranteeing zero latency regardless of payload size",
                f"By applying explicit guarantees, well-defined ordering, and predictable error handling for {topics[3 % len(topics)]}",
                "D",
                f"Option D is correct because {subject} relies on explicit ordering guarantees and structured error handling rather than silent assumptions.",
                topics[3 % len(topics)],
            ),
            (
                f"Which diagnostic metric best verifies healthy {subject} execution in {topics[4 % len(topics)]}?",
                f"Measuring correctness invariants, tail latency, and resource utilization within {topics[4 % len(topics)]}",
                "Counting total lines of source comments regardless of execution",
                "Relying solely on local variable naming conventions",
                "Disabling automated unit and integration verification suites",
                "A",
                f"Option A is correct because monitoring correctness invariants, tail latency, and resource bounds directly reflects {topics[4 % len(topics)]} health.",
                topics[4 % len(topics)],
            ),
        ]

        generated: List[McqQuestionItem] = []
        idx = 0
        while len(generated) < number_of_questions and idx < number_of_questions * 3:
            tpl = templates[idx % len(templates)]
            variant_suffix = f" [Scenario #{(idx // len(templates)) + 1}]" if idx >= len(templates) else ""
            q_text = f"{tpl[0]}{variant_suffix}"
            if not is_similar_question(q_text, avoid_set):
                avoid_set.append(q_text)
                generated.append(
                    McqQuestionItem.model_validate(
                        {
                            "questionId": f"mcq-mock-{idx + 1}-{uuid.uuid4().hex[:6]}",
                            "questionText": q_text,
                            "optionA": tpl[1],
                            "optionB": tpl[2],
                            "optionC": tpl[3],
                            "optionD": tpl[4],
                            "correctOption": tpl[5],
                            "explanation": tpl[6],
                            "topic": tpl[7],
                            "difficulty": diff,
                        }
                    )
                )
            idx += 1
        return generated


def _build_question_prompts(
    technology: str,
    difficulty: str,
    interview_type: str,
    number_of_questions: int,
    weak_topics: Optional[List[str]] = None,
    avoid_questions: Optional[List[str]] = None,
) -> tuple[str, str]:
    topic_guidance = _topic_guidance_for(technology)
    weak_clause = ""
    if weak_topics:
        cleaned_weak = [w.strip() for w in weak_topics if w and w.strip()]
        if cleaned_weak:
            weak_clause = f"\n- Prioritize these candidate weak topics where appropriate: {', '.join(cleaned_weak[:5])}."

    avoid_clause = ""
    if avoid_questions:
        cleaned_avoid = [q.strip() for q in avoid_questions if q and q.strip()]
        if cleaned_avoid:
            avoid_bullets = "\n  * ".join(cleaned_avoid[:10])
            avoid_clause = f"\n- Do NOT repeat or paraphrase any of these already-asked questions:\n  * {avoid_bullets}"

    system_prompt = (
        "You are a Principal Software Engineer conducting structured technical and behavioral interviews. "
        "Respond with valid JSON ONLY containing a top-level 'questions' array. "
        "Every questionText MUST be a complete, unambiguous interview question strictly relevant to the requested technology and round."
    )

    user_prompt = f"""Generate exactly {number_of_questions} unique {difficulty}-level interview questions for {technology} in a {interview_type} interview round.

Difficulty calibration:
- Beginner: foundational definitions, core syntax/semantics, basic usage with simple examples.
- Intermediate: internal mechanisms, real-world debugging, memory/performance trade-offs, design decisions.
- Advanced: runtime/engine internals, concurrency, scalability, failure modes, distributed systems architecture.

Interview type rules:
- Technical: stay strictly within {technology}. Do NOT generate questions about unrelated languages or frameworks.
- HR: focus on behavioral, teamwork, ownership, and conflict scenarios (STAR method) tailored to a {technology} developer.
- Mixed: provide a balanced blend of {technology} technical questions and behavioral HR questions.

Topic variety & quality rules:
- {topic_guidance}
- Vary question styles (conceptual explanation, debugging/scenario, trade-off comparison, design/optimization).
- Return exactly {number_of_questions} distinct items; never repeat or paraphrase the same question.{weak_clause}{avoid_clause}
- sampleIdealAnswer must directly answer the question at the {difficulty} level using clear language and a practical example where helpful, without inventing unsupported claims.

Return ONLY a JSON object with this exact structure:
{{
  "questions": [
    {{
      "questionId": "q-1",
      "questionText": "Complete, specific interview question.",
      "topic": "Concise subtopic name",
      "difficulty": "{difficulty}",
      "expectedConcepts": ["concept1", "concept2", "concept3", "concept4"],
      "sampleIdealAnswer": "Clear benchmark model answer matching the selected difficulty."
    }}
  ]
}}"""

    return system_prompt, user_prompt


def _validate_question_items(
    raw_list: List[Any],
    technology: str,
    difficulty: str,
    limit: int,
    existing_texts: Optional[List[str]] = None,
) -> List[QuestionItem]:
    items: List[QuestionItem] = []
    seen_texts: List[str] = list(existing_texts or [])
    seen_ids = set()

    for idx, q in enumerate(raw_list):
        if not isinstance(q, dict):
            continue
        question_text = str(q.get("questionText") or "").strip()
        if len(question_text) < 15 or " " not in question_text:
            continue

        if is_similar_question(question_text, seen_texts):
            continue
        seen_texts.append(question_text)

        raw_id = str(q.get("questionId") or "").strip()
        if not raw_id or raw_id in seen_ids:
            raw_id = f"q-{technology.lower()[:3]}-{idx + 1}-{uuid.uuid4().hex[:6]}"
        seen_ids.add(raw_id)

        topic = str(q.get("topic") or technology).strip()
        q_difficulty = str(q.get("difficulty") or difficulty).strip()
        expected_concepts = ensure_str_list(q.get("expectedConcepts"))
        sample_answer = q.get("sampleIdealAnswer")
        sample_answer_str = str(sample_answer).strip() if sample_answer and str(sample_answer).strip() else None

        items.append(
            QuestionItem.model_validate(
                {
                    "questionId": raw_id,
                    "questionText": question_text,
                    "topic": topic,
                    "difficulty": q_difficulty,
                    "expectedConcepts": expected_concepts,
                    "sampleIdealAnswer": sample_answer_str,
                }
            )
        )
        if len(items) >= limit:
            break

    return items


def _build_mcq_prompts(
    subject: str,
    difficulty: str,
    number_of_questions: int,
    topic: Optional[str] = None,
    avoid_questions: Optional[List[str]] = None,
) -> tuple[str, str]:
    topic_guidance = _topic_guidance_for(subject)
    topic_clause = (
        f"\n- Focus specifically on the requested topic: {topic.strip()}."
        if topic and topic.strip()
        else f"\n- {topic_guidance}"
    )
    avoid_clause = ""
    if avoid_questions:
        cleaned_avoid = [q.strip() for q in avoid_questions if q and q.strip()]
        if cleaned_avoid:
            avoid_bullets = "\n  * ".join(cleaned_avoid[:15])
            avoid_clause = f"\n- Do NOT repeat or paraphrase any of these existing questions:\n  * {avoid_bullets}"

    system_prompt = (
        "You are a Principal Software Engineer creating rigorous multiple-choice assessments. "
        "Respond with valid JSON ONLY containing a top-level 'questions' array. "
        "Each question must have four distinct, plausible options (A, B, C, D), exactly ONE unambiguously correct option, "
        "and an explanation that explicitly justifies that exact correctOption without contradictions."
    )

    user_prompt = f"""Generate exactly {number_of_questions} unique {difficulty}-level multiple-choice questions for subject "{subject}".

Difficulty calibration:
- Beginner: foundational syntax, core definitions, standard semantics, direct code behavior.
- Intermediate: internal data structures, edge cases, complexity/memory trade-offs, debugging, real-world scenarios.
- Advanced: concurrency/memory models, subtle specification behavior, optimization, distributed architecture, failure modes.

Strict quality rules:
- Every question MUST test genuine {subject} knowledge.{topic_clause}{avoid_clause}
- optionA, optionB, optionC, optionD MUST all be distinct, non-empty, plausible choices (avoid joke options or 'All of the above').
- correctOption MUST be strictly one uppercase letter: "A", "B", "C", or "D".
- Double-check that explanation clearly proves why the option matching correctOption is right and why distractors fail.
- Never repeat questions or duplicate options.

Return ONLY a JSON object with this exact structure:
{{
  "questions": [
    {{
      "questionId": "mcq-1",
      "questionText": "Complete, clear multiple-choice question text.",
      "optionA": "First option text",
      "optionB": "Second option text",
      "optionC": "Third option text",
      "optionD": "Fourth option text",
      "correctOption": "B",
      "explanation": "Clear technical explanation matching option B.",
      "topic": "{topic.strip() if topic and topic.strip() else 'Concise topic name'}",
      "difficulty": "{difficulty}"
    }}
  ]
}}"""
    return system_prompt, user_prompt


def _normalize_mcq_option_key(raw_key: Any, options: Dict[str, str]) -> Optional[str]:
    if raw_key is None:
        return None
    text = str(raw_key).strip()
    upper = text.upper()
    if upper in ("A", "B", "C", "D"):
        return upper
    for prefix in ("OPTION ", "OPT ", "ANSWER "):
        if upper.startswith(prefix):
            tail = upper[len(prefix) :].strip().rstrip(".:)")
            if tail in ("A", "B", "C", "D"):
                return tail
    if len(upper) >= 2 and upper[0] in ("A", "B", "C", "D") and upper[1] in (".", ")", ":"):
        return upper[0]
    lower = text.lower()
    for key, opt_val in options.items():
        if opt_val.strip().lower() == lower:
            return key
    return None


def _validate_mcq_items(
    raw_list: List[Any],
    subject: str,
    difficulty: str,
    limit: int,
    topic_override: Optional[str] = None,
    existing_texts: Optional[List[str]] = None,
) -> List[McqQuestionItem]:
    items: List[McqQuestionItem] = []
    seen_texts: List[str] = list(existing_texts or [])
    seen_ids = set()

    for idx, q in enumerate(raw_list):
        if not isinstance(q, dict):
            continue

        question_text = str(q.get("questionText") or q.get("question") or "").strip()
        if len(question_text) < 12 or " " not in question_text:
            continue
        if is_similar_question(question_text, seen_texts):
            continue

        # Support either optionA..optionD or an options dict/list
        opt_a = str(q.get("optionA") or "").strip()
        opt_b = str(q.get("optionB") or "").strip()
        opt_c = str(q.get("optionC") or "").strip()
        opt_d = str(q.get("optionD") or "").strip()
        if not (opt_a and opt_b and opt_c and opt_d) and isinstance(q.get("options"), dict):
            opts_dict = q["options"]
            opt_a = str(opts_dict.get("A") or opts_dict.get("a") or "").strip()
            opt_b = str(opts_dict.get("B") or opts_dict.get("b") or "").strip()
            opt_c = str(opts_dict.get("C") or opts_dict.get("c") or "").strip()
            opt_d = str(opts_dict.get("D") or opts_dict.get("d") or "").strip()
        elif not (opt_a and opt_b and opt_c and opt_d) and isinstance(q.get("options"), list) and len(q["options"]) >= 4:
            opt_a = str(q["options"][0] or "").strip()
            opt_b = str(q["options"][1] or "").strip()
            opt_c = str(q["options"][2] or "").strip()
            opt_d = str(q["options"][3] or "").strip()

        if not (opt_a and opt_b and opt_c and opt_d):
            continue
        if len({opt_a.lower(), opt_b.lower(), opt_c.lower(), opt_d.lower()}) < 4:
            continue

        options_map = {"A": opt_a, "B": opt_b, "C": opt_c, "D": opt_d}
        correct_key = _normalize_mcq_option_key(
            q.get("correctOption", q.get("correctAnswer", q.get("answer"))),
            options_map,
        )
        if correct_key not in ("A", "B", "C", "D"):
            continue

        explanation = str(q.get("explanation") or "").strip()
        if len(explanation) < 10:
            continue

        raw_id = str(q.get("questionId") or "").strip()
        if not raw_id or raw_id in seen_ids:
            raw_id = f"mcq-{subject.lower()[:3]}-{idx + 1}-{uuid.uuid4().hex[:6]}"
        seen_ids.add(raw_id)

        q_topic = str(q.get("topic") or topic_override or subject).strip() or subject
        q_difficulty = str(q.get("difficulty") or difficulty).strip() or difficulty

        seen_texts.append(question_text)
        items.append(
            McqQuestionItem.model_validate(
                {
                    "questionId": raw_id,
                    "questionText": question_text,
                    "optionA": opt_a,
                    "optionB": opt_b,
                    "optionC": opt_c,
                    "optionD": opt_d,
                    "correctOption": correct_key,
                    "explanation": explanation,
                    "topic": q_topic,
                    "difficulty": q_difficulty,
                }
            )
        )
        if len(items) >= limit:
            break

    return items


def _build_evaluation_prompts(
    question: str,
    expected_concepts: List[str],
    student_answer: str,
    technology: str,
    difficulty: str,
) -> tuple[str, str]:
    system_prompt = (
        "You are a Principal Software Engineer grading a candidate's interview response objectively. "
        "Always respond with a single valid JSON object. Never fabricate scores or technical facts. "
        "Do NOT reward answer length unless it adds genuine accuracy; do NOT penalize concise, technically accurate answers."
    )
    candidate_text = student_answer.strip()
    user_prompt = f"""Evaluate this {technology} ({difficulty}) interview response using our 5-pillar rubric:
- Technical correctness (40%): factual accuracy, sound conceptual explanation, absence of misconceptions.
- Relevance (20%): directly answers the asked question within {technology}. Off-topic answers MUST score <= 20.
- Completeness (20%): covers the key expected concepts without major omissions.
- Clarity (10%): understandable, logically organized explanation.
- Practical understanding (10%): demonstrates applied reasoning or includes a useful example where appropriate.

Question: {question}
Expected Concepts: {expected_concepts}
Candidate Answer: {candidate_text}

Feedback requirements:
- Be specific to what the candidate actually wrote. Never output generic filler such as "Good answer" or "Improve your knowledge".
- List factual mistakes in "incorrectConcepts" (empty list if none).
- Ensure "matchedConcepts" and "missingConcepts" are mutually exclusive.
- Write "modelAnswer" as a clear, accurate {difficulty}-level answer with a practical example where useful, avoiding unnecessary complexity.
- Write "whySuggestedAnswerIsBetter" as 1-2 concrete sentences explaining what the model answer adds over the candidate's response.

Return ONLY a JSON object with these exact keys:
{{
  "correctness": <integer 0-100>,
  "relevance": <integer 0-100>,
  "completeness": <integer 0-100>,
  "clarity": <integer 0-100>,
  "practicalUnderstanding": <integer 0-100>,
  "score": <integer 0-100>,
  "strengths": ["specific strength referencing the candidate's explanation"],
  "weaknesses": ["specific omission or technical gap"],
  "matchedConcepts": ["expected concepts accurately demonstrated"],
  "missingConcepts": ["expected concepts omitted or explained inaccurately"],
  "incorrectConcepts": ["factual errors or misconceptions in the answer, if any"],
  "improvements": ["concrete, actionable step to strengthen the answer"],
  "modelAnswer": "Clear, accurate benchmark answer tailored to the question and difficulty.",
  "whySuggestedAnswerIsBetter": "Concise explanation of why the suggested answer improves on the candidate's response.",
  "explanation": "Concise scoring rationale summarizing correctness, relevance, completeness, clarity, and practical depth."
}}"""

    return system_prompt, user_prompt


def _parse_and_validate_evaluation(
    parsed: Any,
    expected_concepts: List[str],
    provider_name: str,
) -> EvaluationResponse:
    if not isinstance(parsed, dict):
        raise AIProviderError(
            f"Expected JSON object from {provider_name} evaluation, got {type(parsed).__name__}"
        )

    required_fields = ["correctness", "relevance", "completeness", "modelAnswer"]
    missing_fields = [f for f in required_fields if f not in parsed or parsed[f] is None]
    if missing_fields:
        raise AIProviderError(
            f"Incomplete {provider_name} evaluation response: missing required fields: {', '.join(missing_fields)}"
        )

    model_answer = str(parsed["modelAnswer"]).strip()
    if not model_answer:
        raise AIProviderError(f"Incomplete {provider_name} evaluation response: 'modelAnswer' is empty.")

    # Validate core numeric scores strictly (raises ValidationError -> AIProviderError on invalid type/range)
    correctness_raw = parsed["correctness"]
    relevance_raw = parsed["relevance"]
    completeness_raw = parsed["completeness"]

    has_five_pillars = (
        parsed.get("clarity") is not None and parsed.get("practicalUnderstanding") is not None
    )

    # First run Pydantic numeric validator logic by validating or checking range
    probe = EvaluationResponse.model_validate(
        {
            "score": parsed.get("score", 0) if parsed.get("score") is not None else 0,
            "correctness": correctness_raw,
            "relevance": relevance_raw,
            "completeness": completeness_raw,
            "clarity": parsed.get("clarity", 0) if parsed.get("clarity") is not None else 0,
            "practicalUnderstanding": (
                parsed.get("practicalUnderstanding", 0)
                if parsed.get("practicalUnderstanding") is not None
                else 0
            ),
            "modelAnswer": model_answer,
            "provider": provider_name,
        }
    )

    if has_five_pillars:
        composite, adj_correctness, adj_completeness = compute_weighted_score(
            correctness=probe.correctness,
            relevance=probe.relevance,
            completeness=probe.completeness,
            clarity=probe.clarity,
            practical_understanding=probe.practicalUnderstanding,
        )
        clarity_val = probe.clarity
        practical_val = probe.practicalUnderstanding
    else:
        # Backward-compatible handling when upstream/mock omits clarity & practicalUnderstanding
        inferred = clamp_score(
            parsed.get("score")
            if parsed.get("score") is not None
            else (probe.correctness + probe.relevance + probe.completeness) / 3
        )
        clarity_val = clamp_score(parsed.get("clarity"), default=inferred)
        practical_val = clamp_score(parsed.get("practicalUnderstanding"), default=inferred)
        if parsed.get("score") is not None:
            composite = probe.score
            adj_correctness = probe.correctness
            adj_completeness = probe.completeness
            if probe.relevance <= 20:
                composite = min(composite, 25)
                adj_correctness = min(adj_correctness, 25)
                adj_completeness = min(adj_completeness, 25)
        else:
            composite, adj_correctness, adj_completeness = compute_weighted_score(
                correctness=probe.correctness,
                relevance=probe.relevance,
                completeness=probe.completeness,
                clarity=clarity_val,
                practical_understanding=practical_val,
            )

    matched_concepts, missing_concepts = reconcile_concepts(
        expected_concepts=expected_concepts,
        matched_raw=parsed.get("matchedConcepts"),
        missing_raw=parsed.get("missingConcepts", parsed.get("missedConcepts")),
    )
    incorrect_concepts = ensure_str_list(parsed.get("incorrectConcepts"))
    strengths = ensure_str_list(parsed.get("strengths"))
    weaknesses = ensure_str_list(parsed.get("weaknesses"))
    improvements = ensure_str_list(parsed.get("improvements", parsed.get("improvementSuggestions")))

    # Surface factual misconceptions in weaknesses if not already stated
    for mistake in incorrect_concepts:
        if not any(mistake.lower() in w.lower() for w in weaknesses):
            weaknesses.append(f"Incorrect concept: {mistake}")

    if not improvements and missing_concepts:
        improvements.append(f"Incorporate missing key concepts: {', '.join(missing_concepts[:3])}.")

    why_better = str(parsed.get("whySuggestedAnswerIsBetter") or "").strip()
    if not why_better:
        if missing_concepts:
            why_better = (
                f"The suggested answer explicitly addresses omitted concepts ({', '.join(missing_concepts[:3])}) "
                "and organizes the technical explanation clearly."
            )
        else:
            why_better = (
                "The suggested answer provides a concise, structured benchmark response "
                "grounded in core technical mechanisms."
            )

    raw_explanation = str(parsed.get("explanation") or "").strip()
    explanation = raw_explanation or (
        f"Score {composite}/100 under the 5-pillar rubric "
        f"(Correctness {adj_correctness}%, Relevance {probe.relevance}%, "
        f"Completeness {adj_completeness}%, Clarity {clarity_val}%, Practical {practical_val}%)."
    )

    try:
        return EvaluationResponse.model_validate(
            {
                "score": composite,
                "correctness": adj_correctness,
                "relevance": probe.relevance,
                "completeness": adj_completeness,
                "clarity": clarity_val,
                "practicalUnderstanding": practical_val,
                "strengths": strengths,
                "weaknesses": weaknesses,
                "missingConcepts": missing_concepts,
                "missedConcepts": missing_concepts,
                "matchedConcepts": matched_concepts,
                "incorrectConcepts": incorrect_concepts,
                "improvements": improvements,
                "improvementSuggestions": improvements,
                "modelAnswer": model_answer,
                "whySuggestedAnswerIsBetter": why_better,
                "explanation": explanation,
                "rubricWeights": RUBRIC_WEIGHTS,
                "provider": provider_name,
            }
        )
    except Exception as e:
        raise AIProviderError(f"{provider_name} evaluation validation failed: {e}") from e


_SECRET_PATTERNS = (
    re.compile(r"gsk_[A-Za-z0-9_-]{8,}"),
    re.compile(r"AIza[A-Za-z0-9_-]{8,}"),
    re.compile(r"(?i)Bearer\s+[A-Za-z0-9._-]{8,}"),
)


def _sanitize_error_text(
    text: Optional[str],
    secrets_to_mask: Optional[List[Optional[str]]] = None,
) -> str:
    if not text:
        return ""
    cleaned = str(text)
    if secrets_to_mask:
        for secret in secrets_to_mask:
            if secret and secret.strip():
                cleaned = cleaned.replace(secret.strip(), "[REDACTED]")
    for pattern in _SECRET_PATTERNS:
        cleaned = pattern.sub("[REDACTED]", cleaned)
    return cleaned.strip()


def _parse_duration_seconds(raw: Optional[str]) -> Optional[float]:
    if not raw:
        return None
    val = str(raw).strip().lower()
    if not val:
        return None
    try:
        parsed = float(val)
        return parsed if parsed >= 0 else None
    except ValueError:
        pass

    total = 0.0
    matched = False
    for amount, unit in re.findall(r"(\d+(?:\.\d+)?)(ms|s|m|h)", val):
        matched = True
        num = float(amount)
        if unit == "ms":
            total += num / 1000.0
        elif unit == "s":
            total += num
        elif unit == "m":
            total += num * 60.0
        elif unit == "h":
            total += num * 3600.0
    return total if matched else None


def _extract_rate_limit_details(
    res: httpx.Response,
    secrets_to_mask: Optional[List[Optional[str]]] = None,
) -> Dict[str, Any]:
    retry_after_header = _parse_duration_seconds(res.headers.get("Retry-After"))
    reset_tokens = _parse_duration_seconds(res.headers.get("x-ratelimit-reset-tokens"))
    reset_requests = _parse_duration_seconds(res.headers.get("x-ratelimit-reset-requests"))
    remaining_tokens = res.headers.get("x-ratelimit-remaining-tokens")
    remaining_requests = res.headers.get("x-ratelimit-remaining-requests")
    limit_tokens = res.headers.get("x-ratelimit-limit-tokens")
    limit_requests = res.headers.get("x-ratelimit-limit-requests")

    suggested_wait = retry_after_header
    if suggested_wait is None:
        candidates = [x for x in (reset_tokens, reset_requests) if x is not None and x > 0]
        if candidates:
            suggested_wait = max(candidates)

    error_code = None
    error_type = None
    raw_message = ""
    try:
        body = res.json()
        if isinstance(body, dict) and isinstance(body.get("error"), dict):
            err_obj = body["error"]
            error_code = err_obj.get("code")
            error_type = err_obj.get("type")
            raw_message = err_obj.get("message") or ""
        elif isinstance(body, dict) and body.get("detail"):
            raw_message = str(body.get("detail"))
    except Exception:
        try:
            raw_message = res.text or ""
        except Exception:
            raw_message = ""

    sanitized_msg = _sanitize_error_text(raw_message, secrets_to_mask)
    if suggested_wait is None and sanitized_msg:
        match = re.search(r"try again in\s+(\d+(?:\.\d+)?)\s*(ms|s|m|h)", sanitized_msg, re.IGNORECASE)
        if match:
            suggested_wait = _parse_duration_seconds(f"{match.group(1)}{match.group(2)}")

    lower_msg = sanitized_msg.lower()
    lower_type = (error_type or "").strip().lower()
    if (
        "per day" in lower_msg
        or "tpd" in lower_msg
        or "rpd" in lower_msg
        or (suggested_wait is not None and suggested_wait >= 120.0)
    ):
        limit_scope = "daily_quota"
    elif "tpm" in lower_msg or "tokens per minute" in lower_msg or lower_type == "tokens" or str(remaining_tokens) == "0":
        limit_scope = "tpm"
    elif "rpm" in lower_msg or "requests per minute" in lower_msg or lower_type == "requests" or str(remaining_requests) == "0":
        limit_scope = "rpm"
    else:
        limit_scope = "rate_limit"

    return {
        "retry_after_header": retry_after_header,
        "suggested_wait": suggested_wait,
        "error_code": _sanitize_error_text(error_code, secrets_to_mask) if error_code else None,
        "error_type": _sanitize_error_text(error_type, secrets_to_mask) if error_type else None,
        "limit_scope": limit_scope,
        "limit_tokens": limit_tokens,
        "remaining_tokens": remaining_tokens,
        "limit_requests": limit_requests,
        "remaining_requests": remaining_requests,
        "sanitized_message": sanitized_msg[:300] if sanitized_msg else "",
    }


def _format_wait_phrase(wait_seconds: float) -> str:
    ceil_sec = max(1, int(math.ceil(wait_seconds)))
    if ceil_sec >= 120:
        mins = max(1, int(math.ceil(ceil_sec / 60)))
        return f"about {mins} minute(s)"
    return f"about {ceil_sec} seconds"


def _format_rate_limit_user_message(
    provider_label: str,
    wait_seconds: Optional[float],
    limit_scope: str = "rate_limit",
) -> str:
    wait_phrase = _format_wait_phrase(wait_seconds) if (wait_seconds is not None and wait_seconds >= 1.0) else None
    if limit_scope == "daily_quota":
        if wait_phrase:
            return (
                f"{provider_label} daily API quota reached. "
                f"Please wait for the quota reset ({wait_phrase}) before retrying."
            )
        return f"{provider_label} daily API quota reached. Please wait for the quota reset before retrying."
    if limit_scope == "tpm":
        if wait_phrase:
            return (
                f"{provider_label} token-per-minute (TPM) limit exceeded. "
                f"Please wait {wait_phrase} and click Retry."
            )
        return f"{provider_label} token-per-minute (TPM) limit exceeded. Please wait a moment and click Retry."
    if limit_scope == "rpm":
        if wait_phrase:
            return (
                f"{provider_label} requests-per-minute (RPM) limit exceeded. "
                f"Please wait {wait_phrase} and click Retry."
            )
        return f"{provider_label} requests-per-minute (RPM) limit exceeded. Please wait a moment and click Retry."
    if wait_phrase:
        return f"{provider_label} AI rate limit exceeded. Please wait {wait_phrase} and try again."
    return f"{provider_label} AI rate limit exceeded. Please wait a moment and try again."


_MAX_CONCURRENT_UPSTREAM_CALLS = 4
_LOOP_SEMAPHORES: "WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore]" = WeakKeyDictionary()


def _get_upstream_semaphore() -> Optional[asyncio.Semaphore]:
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return None
    sem = _LOOP_SEMAPHORES.get(loop)
    if sem is None:
        sem = asyncio.Semaphore(_MAX_CONCURRENT_UPSTREAM_CALLS)
        _LOOP_SEMAPHORES[loop] = sem
    return sem


class _RetryableHttpMixin:
    async def _post_with_retry(
        self,
        url: str,
        headers: Dict[str, str],
        payload: Dict[str, Any],
        provider_label: str,
        timeout: float,
        max_retries: int,
        retry_delay: float,
        custom_client: Optional[httpx.AsyncClient] = None,
        rate_limit_base_delay: Optional[float] = None,
        max_rate_limit_wait: float = 8.0,
        max_total_rate_limit_wait: float = 12.0,
        secrets_to_mask: Optional[List[Optional[str]]] = None,
    ) -> httpx.Response:
        bounded_retries = min(max(0, int(max_retries)), 4)
        base_429_delay = (
            float(rate_limit_base_delay)
            if rate_limit_base_delay is not None
            else (0.0 if custom_client is not None else 1.5)
        )
        attempt = 0
        total_rate_wait = 0.0
        last_exc: Optional[Exception] = None
        semaphore = None if custom_client is not None else _get_upstream_semaphore()

        while attempt <= bounded_retries:
            try:
                if custom_client is not None:
                    res = await custom_client.post(url, headers=headers, json=payload)
                elif semaphore is not None:
                    async with semaphore:
                        async with httpx.AsyncClient(timeout=timeout) as cli:
                            res = await cli.post(url, headers=headers, json=payload)
                else:
                    async with httpx.AsyncClient(timeout=timeout) as cli:
                        res = await cli.post(url, headers=headers, json=payload)
            except httpx.TimeoutException as e:
                last_exc = e
                logger.warning("%s API request timed out (attempt %d/%d)", provider_label, attempt + 1, bounded_retries + 1)
                if attempt < bounded_retries:
                    if retry_delay > 0:
                        await asyncio.sleep(retry_delay * (attempt + 1))
                    attempt += 1
                    continue
                raise AIProviderTimeoutError(f"{provider_label} API request timed out. Please try again.") from e
            except httpx.RequestError as e:
                last_exc = e
                logger.warning(
                    "%s API network error (%s) on attempt %d/%d",
                    provider_label,
                    e.__class__.__name__,
                    attempt + 1,
                    bounded_retries + 1,
                )
                if attempt < bounded_retries:
                    if retry_delay > 0:
                        await asyncio.sleep(retry_delay * (attempt + 1))
                    attempt += 1
                    continue
                raise AIProviderError(
                    f"Unable to reach {provider_label} API service: {e.__class__.__name__}"
                ) from e

            # Never retry authentication or authorization errors (401/403)
            if res.status_code == 401:
                raise AIProviderAuthError(
                    f"Invalid {provider_label.upper()}_API_KEY: {provider_label} API returned HTTP 401 (authentication failed). Please check ai-service/.env."
                )
            if res.status_code == 403:
                raise AIProviderAuthError(
                    f"{provider_label} API returned HTTP 403 (access forbidden): verify API key permissions and account access in ai-service/.env."
                )

            if res.status_code == 429:
                info = _extract_rate_limit_details(res, secrets_to_mask=secrets_to_mask)
                retry_after_header = info["retry_after_header"]
                suggested_wait = info["suggested_wait"]
                error_code = info["error_code"]
                error_type = info["error_type"]
                limit_scope = info["limit_scope"]
                sanitized_msg = info["sanitized_message"]

                logger.warning(
                    "%s API rate limited (HTTP 429, attempt %d/%d, scope=%s, type=%s, code=%s, wait=%s, rem_tok=%s/%s, rem_req=%s/%s): %s",
                    provider_label,
                    attempt + 1,
                    bounded_retries + 1,
                    limit_scope,
                    error_type or "unknown",
                    error_code or "rate_limit_exceeded",
                    f"{suggested_wait:.2f}s" if suggested_wait is not None else "unspecified",
                    info["remaining_tokens"] or "?",
                    info["limit_tokens"] or "?",
                    info["remaining_requests"] or "?",
                    info["limit_requests"] or "?",
                    sanitized_msg or "No upstream error detail",
                )

                # Never sleep-retry daily/extended quota exhaustion; fail immediately with clear reset message
                if attempt < bounded_retries and limit_scope != "daily_quota":
                    sleep_seconds: Optional[float] = None
                    if retry_after_header is not None and retry_after_header > 0:
                        if (
                            retry_after_header <= max_rate_limit_wait
                            and (total_rate_wait + retry_after_header) <= max_total_rate_limit_wait
                        ):
                            sleep_seconds = retry_after_header
                    else:
                        exp_delay = min(max_rate_limit_wait, base_429_delay * (2 ** attempt))
                        candidate = exp_delay
                        if suggested_wait is not None and 0 < suggested_wait <= max_rate_limit_wait:
                            candidate = max(exp_delay, suggested_wait)
                        if (total_rate_wait + candidate) <= max_total_rate_limit_wait:
                            sleep_seconds = candidate

                    if sleep_seconds is not None:
                        if sleep_seconds > 0:
                            await asyncio.sleep(sleep_seconds)
                            total_rate_wait += sleep_seconds
                        attempt += 1
                        continue

                raise AIProviderRateLimitError(
                    _format_rate_limit_user_message(provider_label, suggested_wait, limit_scope=limit_scope),
                    retry_after=suggested_wait,
                    error_code=error_code,
                    status_code=429,
                    limit_scope=limit_scope,
                )

            if res.status_code in (500, 502, 503, 504) and attempt < bounded_retries:
                logger.warning(
                    "%s API returned transient HTTP %d (attempt %d/%d)",
                    provider_label,
                    res.status_code,
                    attempt + 1,
                    bounded_retries + 1,
                )
                if retry_delay > 0:
                    await asyncio.sleep(retry_delay * (attempt + 1))
                attempt += 1
                continue

            return res

        raise AIProviderError(f"{provider_label} API request failed: {last_exc}")


class GeminiAIProvider(BaseAIProvider, _RetryableHttpMixin):
    """
    Live Google Gemini LLM API provider with structured JSON validation,
    typed error handling, and transient retry support.
    """

    def __init__(
        self,
        api_key: str,
        model_name: str = "gemini-1.5-flash",
        timeout: float = 25.0,
        max_retries: int = 1,
        client: Optional[httpx.AsyncClient] = None,
    ):
        if not is_valid_api_key(api_key):
            raise AIProviderConfigurationError(
                "GEMINI_API_KEY is missing in your ai-service/.env file."
            )
        self.api_key = api_key.strip()
        self.model_name = (model_name or "gemini-1.5-flash").strip()
        self.timeout = timeout
        self.max_retries = max_retries
        self._custom_client = client

    async def _generate_json(self, system_prompt: str, user_prompt: str, temperature: float) -> Any:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model_name}:generateContent?key={self.api_key}"
        payload = {
            "contents": [{"parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json",
            },
        }
        res = await self._post_with_retry(
            url=url,
            headers={"Content-Type": "application/json"},
            payload=payload,
            provider_label="Gemini",
            timeout=self.timeout,
            max_retries=self.max_retries,
            retry_delay=0.0 if self._custom_client is not None else 0.4,
            custom_client=self._custom_client,
        )

        if res.status_code != 200:
            raise AIProviderError(f"Gemini API returned HTTP {res.status_code}: {res.text}")

        try:
            data = res.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            return extract_json_payload(text)
        except Exception as e:
            raise AIProviderError(f"Failed to parse Gemini response as JSON: {e}") from e

    async def generate_questions(
        self,
        technology: str,
        difficulty: str,
        interview_type: str,
        number_of_questions: int,
        weak_topics: Optional[List[str]] = None,
        avoid_questions: Optional[List[str]] = None,
    ) -> List[QuestionItem]:
        system_prompt, user_prompt = _build_question_prompts(
            technology=technology,
            difficulty=difficulty,
            interview_type=interview_type,
            number_of_questions=number_of_questions,
            weak_topics=weak_topics,
            avoid_questions=avoid_questions,
        )
        parsed = await self._generate_json(system_prompt, user_prompt, temperature=0.35)

        if isinstance(parsed, dict) and isinstance(parsed.get("questions"), list):
            raw_list = parsed["questions"]
        elif isinstance(parsed, list):
            raw_list = parsed
        else:
            raise AIProviderError(f"Expected array of questions from Gemini, got {type(parsed).__name__}")

        items = _validate_question_items(
            raw_list=raw_list,
            technology=technology,
            difficulty=difficulty,
            limit=number_of_questions,
            existing_texts=avoid_questions,
        )
        if not items:
            raise AIProviderError("Gemini generated zero valid complete interview questions.")
        return items

    async def evaluate_answer(
        self,
        question: str,
        expected_concepts: List[str],
        student_answer: str,
        technology: str,
        difficulty: str = "Intermediate",
    ) -> EvaluationResponse:
        if is_empty_answer(student_answer):
            return EvaluationResponse.model_validate(
                build_empty_evaluation_payload(
                    question=question,
                    expected_concepts=expected_concepts,
                    technology=technology,
                    provider_name="gemini",
                )
            )

        system_prompt, user_prompt = _build_evaluation_prompts(
            question=question,
            expected_concepts=expected_concepts,
            student_answer=student_answer,
            technology=technology,
            difficulty=difficulty,
        )
        parsed = await self._generate_json(system_prompt, user_prompt, temperature=0.2)
        return _parse_and_validate_evaluation(parsed, expected_concepts, provider_name="gemini")

    async def generate_mcqs(
        self,
        subject: str,
        difficulty: str,
        number_of_questions: int,
        topic: Optional[str] = None,
        avoid_questions: Optional[List[str]] = None,
    ) -> List[McqQuestionItem]:
        collected: List[McqQuestionItem] = []
        already_asked: List[str] = list(avoid_questions or [])
        chunk_max = 15

        while len(collected) < number_of_questions:
            batch_size = min(chunk_max, number_of_questions - len(collected))
            system_prompt, user_prompt = _build_mcq_prompts(
                subject=subject,
                difficulty=difficulty,
                number_of_questions=batch_size,
                topic=topic,
                avoid_questions=already_asked,
            )
            parsed = await self._generate_json(system_prompt, user_prompt, temperature=0.35)
            raw_list = (
                parsed.get("questions", [])
                if isinstance(parsed, dict)
                else (parsed if isinstance(parsed, list) else [])
            )
            if not isinstance(raw_list, list):
                raise AIProviderError("Gemini API did not return a 'questions' list for MCQs.")

            validated = _validate_mcq_items(
                raw_list=raw_list,
                subject=subject,
                difficulty=difficulty,
                limit=batch_size,
                topic_override=topic,
                existing_texts=already_asked,
            )
            if not validated:
                break
            collected.extend(validated)
            already_asked.extend([it.questionText for it in validated])
            if self._custom_client is not None:
                break

        if not collected:
            raise AIProviderError("Gemini API generated zero valid MCQ questions.")
        return collected[:number_of_questions]


class GroqAIProvider(BaseAIProvider, _RetryableHttpMixin):
    """
    Live Groq Cloud LLM API provider (OpenAI-compatible Chat Completions endpoint).
    Uses official Groq endpoint https://api.groq.com/openai/v1/chat/completions.
    Does NOT use silent mock fallback: raises typed errors on configuration or API failures.
    """

    DEFAULT_BASE_URL = "https://api.groq.com/openai/v1"
    DEFAULT_MODEL = "openai/gpt-oss-120b"

    def __init__(
        self,
        api_key: Optional[str],
        model_name: str = DEFAULT_MODEL,
        base_url: str = DEFAULT_BASE_URL,
        timeout: float = 25.0,
        max_retries: int = 2,
        rate_limit_base_delay: Optional[float] = None,
        max_rate_limit_wait: float = 8.0,
        max_total_rate_limit_wait: float = 12.0,
        client: Optional[httpx.AsyncClient] = None,
    ):
        if not is_valid_api_key(api_key):
            raise AIProviderConfigurationError(
                "GROQ_API_KEY is missing in your ai-service/.env file."
            )
        self.api_key = api_key.strip()
        self.model_name = (model_name or self.DEFAULT_MODEL).strip()
        self.base_url = (base_url or self.DEFAULT_BASE_URL).strip().rstrip("/")
        self.timeout = min(float(timeout), 25.0)
        self.max_retries = min(max(0, int(max_retries)), 4)
        self.rate_limit_base_delay = rate_limit_base_delay
        self.max_rate_limit_wait = max_rate_limit_wait
        self.max_total_rate_limit_wait = max_total_rate_limit_wait
        self._custom_client = client

    async def _chat_completion_json(
        self,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.3,
        max_tokens: int = 2500,
        max_retries_override: Optional[int] = None,
    ) -> Any:
        url = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.model_name,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": temperature,
            "max_tokens": max_tokens,
            "response_format": {"type": "json_object"},
        }

        retries = self.max_retries if max_retries_override is None else max_retries_override
        res = await self._post_with_retry(
            url=url,
            headers=headers,
            payload=payload,
            provider_label="Groq",
            timeout=self.timeout,
            max_retries=retries,
            retry_delay=0.0 if self._custom_client is not None else 0.4,
            custom_client=self._custom_client,
            rate_limit_base_delay=self.rate_limit_base_delay,
            max_rate_limit_wait=self.max_rate_limit_wait,
            max_total_rate_limit_wait=self.max_total_rate_limit_wait,
            secrets_to_mask=[self.api_key],
        )

        if res.status_code != 200:
            err_msg = f"Groq API returned HTTP {res.status_code}"
            try:
                err_body = res.json()
                if isinstance(err_body, dict) and isinstance(err_body.get("error"), dict):
                    msg = _sanitize_error_text(err_body["error"].get("message"), [self.api_key])
                    if msg:
                        err_msg = f"Groq API error ({res.status_code}): {msg}"
            except Exception:
                pass
            raise AIProviderError(err_msg)

        try:
            body = res.json()
            content = body["choices"][0]["message"]["content"]
            return extract_json_payload(content)
        except Exception as e:
            raise AIProviderError(f"Failed to parse Groq API response as JSON: {_sanitize_error_text(str(e), [self.api_key])}") from e

    async def generate_questions(
        self,
        technology: str,
        difficulty: str,
        interview_type: str,
        number_of_questions: int,
        weak_topics: Optional[List[str]] = None,
        avoid_questions: Optional[List[str]] = None,
    ) -> List[QuestionItem]:
        system_prompt, user_prompt = _build_question_prompts(
            technology=technology,
            difficulty=difficulty,
            interview_type=interview_type,
            number_of_questions=number_of_questions,
            weak_topics=weak_topics,
            avoid_questions=avoid_questions,
        )
        parsed = await self._chat_completion_json(
            system_prompt, user_prompt, temperature=0.4, max_tokens=3000
        )

        if isinstance(parsed, dict) and isinstance(parsed.get("questions"), list):
            raw_list = parsed["questions"]
        elif isinstance(parsed, list):
            raw_list = parsed
        else:
            raise AIProviderError("Groq API did not return a 'questions' list.")

        items = _validate_question_items(
            raw_list=raw_list,
            technology=technology,
            difficulty=difficulty,
            limit=number_of_questions,
            existing_texts=avoid_questions,
        )

        # Single top-up attempt if deduplication or invalid items left fewer than requested
        if 0 < len(items) < number_of_questions and self._custom_client is None:
            remaining = number_of_questions - len(items)
            already_asked = list(avoid_questions or []) + [it.questionText for it in items]
            top_sys, top_usr = _build_question_prompts(
                technology=technology,
                difficulty=difficulty,
                interview_type=interview_type,
                number_of_questions=remaining,
                weak_topics=weak_topics,
                avoid_questions=already_asked,
            )
            try:
                top_parsed = await self._chat_completion_json(
                    top_sys,
                    top_usr,
                    temperature=0.45,
                    max_tokens=2000,
                    max_retries_override=0,
                )
                top_raw = (
                    top_parsed.get("questions", [])
                    if isinstance(top_parsed, dict)
                    else (top_parsed if isinstance(top_parsed, list) else [])
                )
                items.extend(
                    _validate_question_items(
                        raw_list=top_raw,
                        technology=technology,
                        difficulty=difficulty,
                        limit=remaining,
                        existing_texts=already_asked,
                    )
                )
            except Exception as exc:
                logger.warning("Top-up question generation failed after initial batch: %s", exc)

        if not items:
            raise AIProviderError("Groq API generated zero valid complete interview questions.")

        return items

    async def generate_mcqs(
        self,
        subject: str,
        difficulty: str,
        number_of_questions: int,
        topic: Optional[str] = None,
        avoid_questions: Optional[List[str]] = None,
    ) -> List[McqQuestionItem]:
        collected: List[McqQuestionItem] = []
        already_asked: List[str] = list(avoid_questions or [])
        chunk_max = 15
        max_batches = 4
        batch_num = 0

        while len(collected) < number_of_questions and batch_num < max_batches:
            batch_num += 1
            remaining = number_of_questions - len(collected)
            batch_size = min(chunk_max, remaining)
            system_prompt, user_prompt = _build_mcq_prompts(
                subject=subject,
                difficulty=difficulty,
                number_of_questions=batch_size,
                topic=topic,
                avoid_questions=already_asked,
            )
            max_toks = min(4500, max(1800, 320 * batch_size + 400))
            parsed = await self._chat_completion_json(
                system_prompt,
                user_prompt,
                temperature=0.35,
                max_tokens=max_toks,
                max_retries_override=0 if collected else None,
            )
            raw_list = (
                parsed.get("questions", [])
                if isinstance(parsed, dict)
                else (parsed if isinstance(parsed, list) else [])
            )
            if not isinstance(raw_list, list):
                if not collected:
                    raise AIProviderError("Groq API did not return a 'questions' list for MCQs.")
                break

            validated = _validate_mcq_items(
                raw_list=raw_list,
                subject=subject,
                difficulty=difficulty,
                limit=remaining,
                topic_override=topic,
                existing_texts=already_asked,
            )
            if not validated:
                break
            collected.extend(validated)
            already_asked.extend([it.questionText for it in validated])
            if self._custom_client is not None:
                break

        if not collected:
            raise AIProviderError("Groq API generated zero valid MCQ questions.")

        return collected[:number_of_questions]

    async def evaluate_answer(
        self,
        question: str,
        expected_concepts: List[str],
        student_answer: str,
        technology: str,
        difficulty: str = "Intermediate",
    ) -> EvaluationResponse:
        if is_empty_answer(student_answer):
            return EvaluationResponse.model_validate(
                build_empty_evaluation_payload(
                    question=question,
                    expected_concepts=expected_concepts,
                    technology=technology,
                    provider_name="groq",
                )
            )

        system_prompt, user_prompt = _build_evaluation_prompts(
            question=question,
            expected_concepts=expected_concepts,
            student_answer=student_answer,
            technology=technology,
            difficulty=difficulty,
        )
        parsed = await self._chat_completion_json(
            system_prompt, user_prompt, temperature=0.2, max_tokens=1400
        )
        return _parse_and_validate_evaluation(parsed, expected_concepts, provider_name="groq")

    async def evaluate_batch(
        self,
        items: List[Dict[str, Any]],
        technology: str,
        difficulty: str = "Intermediate",
    ) -> Tuple[List[EvaluationResponse], int]:
        """
        Evaluate a list of answers in chunks of up to 5 non-empty questions per Groq call
        (reducing a 5-question interview submission from 5 upstream AI calls to 1).
        Blank answers are scored deterministically locally without spending Groq quota.
        """
        results: List[Optional[EvaluationResponse]] = [None] * len(items)
        non_empty_indices: List[int] = []

        for idx, item in enumerate(items):
            ans = item.get("studentAnswer", "")
            if is_empty_answer(ans):
                results[idx] = EvaluationResponse.model_validate(
                    build_empty_evaluation_payload(
                        question=item["question"],
                        expected_concepts=item.get("expectedConcepts") or [],
                        technology=technology,
                        provider_name="groq",
                    )
                )
            else:
                non_empty_indices.append(idx)

        ai_calls_made = 0
        chunk_size = 5
        for start in range(0, len(non_empty_indices), chunk_size):
            chunk_idx = non_empty_indices[start : start + chunk_size]
            if len(chunk_idx) == 1:
                i = chunk_idx[0]
                item = items[i]
                results[i] = await self.evaluate_answer(
                    question=item["question"],
                    expected_concepts=item.get("expectedConcepts") or [],
                    student_answer=item["studentAnswer"],
                    technology=technology,
                    difficulty=item.get("difficulty") or difficulty,
                )
                ai_calls_made += 1
                continue

            chunk_items = [items[i] for i in chunk_idx]
            system_prompt, user_prompt = _build_batch_evaluation_prompts(
                chunk_items=chunk_items,
                technology=technology,
                difficulty=difficulty,
            )
            max_toks = min(3800, 650 * len(chunk_items) + 400)
            parsed = await self._chat_completion_json(
                system_prompt, user_prompt, temperature=0.2, max_tokens=max_toks
            )
            ai_calls_made += 1

            batch_evals = _parse_batch_evaluation_response(
                parsed=parsed,
                chunk_items=chunk_items,
                provider_name="groq",
            )
            for local_pos, orig_idx in enumerate(chunk_idx):
                results[orig_idx] = batch_evals[local_pos]

        final_results: List[EvaluationResponse] = []
        for idx, r in enumerate(results):
            if r is None:
                raise AIProviderError(f"Batch evaluation did not produce a result for item index {idx}.")
            final_results.append(r)

        return final_results, ai_calls_made


def _build_batch_evaluation_prompts(
    chunk_items: List[Dict[str, Any]],
    technology: str,
    difficulty: str,
) -> tuple[str, str]:
    system_prompt = (
        "You are a Principal Software Engineer grading multiple candidate interview responses objectively. "
        "Always respond with valid JSON ONLY containing a top-level 'evaluations' array in matching item order. "
        "Never fabricate scores or technical facts. Evaluate every item independently using the exact 5-pillar rubric."
    )
    serialized_items = []
    for idx, item in enumerate(chunk_items):
        serialized_items.append(
            {
                "index": idx,
                "difficulty": item.get("difficulty") or difficulty,
                "question": item["question"],
                "expectedConcepts": item.get("expectedConcepts") or [],
                "studentAnswer": str(item.get("studentAnswer") or "").strip(),
            }
        )

    user_prompt = f"""Evaluate all {len(chunk_items)} {technology} interview responses below using our 5-pillar rubric:
- Technical correctness (40%): factual accuracy and absence of misconceptions.
- Relevance (20%): directly answers the asked question within {technology}. Off-topic answers MUST score <= 20.
- Completeness (20%): covers expected concepts without major omissions.
- Clarity (10%): concise, logical structure.
- Practical understanding (10%): applied reasoning or useful example where appropriate.

Items to evaluate:
{json.dumps(serialized_items, ensure_ascii=False)}

Return ONLY a JSON object with this exact structure (one entry per index 0..{len(chunk_items) - 1}):
{{
  "evaluations": [
    {{
      "index": 0,
      "correctness": <integer 0-100>,
      "relevance": <integer 0-100>,
      "completeness": <integer 0-100>,
      "clarity": <integer 0-100>,
      "practicalUnderstanding": <integer 0-100>,
      "score": <integer 0-100>,
      "strengths": ["specific strength referencing the candidate's answer"],
      "weaknesses": ["specific technical gap or omission"],
      "matchedConcepts": ["expected concepts demonstrated"],
      "missingConcepts": ["expected concepts omitted or inaccurate"],
      "incorrectConcepts": ["factual errors if any"],
      "improvements": ["concrete actionable improvement"],
      "modelAnswer": "Clear, accurate benchmark answer tailored to the question and difficulty.",
      "whySuggestedAnswerIsBetter": "1-2 sentences explaining why the model answer is stronger.",
      "explanation": "Concise scoring rationale summarizing all 5 rubric dimensions."
    }}
  ]
}}"""
    return system_prompt, user_prompt


def _parse_batch_evaluation_response(
    parsed: Any,
    chunk_items: List[Dict[str, Any]],
    provider_name: str,
) -> List[EvaluationResponse]:
    if not isinstance(parsed, dict) or not isinstance(parsed.get("evaluations"), list):
        raise AIProviderError(f"{provider_name} batch evaluation did not return an 'evaluations' list.")

    raw_evals = parsed["evaluations"]
    expected_len = len(chunk_items)
    if len(raw_evals) < expected_len:
        raise AIProviderError(
            f"Incomplete {provider_name} batch evaluation: expected {expected_len} items, got {len(raw_evals)}."
        )

    by_index: Dict[int, Any] = {}
    for pos, entry in enumerate(raw_evals):
        if isinstance(entry, dict) and entry.get("index") is not None:
            try:
                idx_val = int(entry["index"])
                if 0 <= idx_val < expected_len and idx_val not in by_index:
                    by_index[idx_val] = entry
            except (ValueError, TypeError):
                pass

    validated: List[EvaluationResponse] = []
    for idx in range(expected_len):
        raw_entry = by_index.get(idx) if len(by_index) == expected_len else raw_evals[idx]
        expected_concepts = chunk_items[idx].get("expectedConcepts") or []
        validated.append(
            _parse_and_validate_evaluation(
                parsed=raw_entry,
                expected_concepts=expected_concepts,
                provider_name=provider_name,
            )
        )
    return validated


def get_ai_provider() -> BaseAIProvider:
    """Factory to retrieve configured AI provider based on environment variables."""
    settings.refresh_from_dotenv_if_needed()
    provider_type = settings.AI_PROVIDER.lower().strip()

    if provider_type == "groq":
        return GroqAIProvider(
            api_key=settings.GROQ_API_KEY,
            model_name=settings.GROQ_MODEL,
            base_url=settings.GROQ_BASE_URL,
            timeout=settings.GROQ_TIMEOUT_SECONDS,
        )

    if provider_type == "gemini":
        if not is_valid_api_key(settings.GEMINI_API_KEY):
            raise AIProviderConfigurationError(
                "GEMINI_API_KEY is missing in your ai-service/.env file."
            )
        return GeminiAIProvider(api_key=settings.GEMINI_API_KEY, model_name=settings.GEMINI_MODEL)

    if provider_type == "mock":
        return MockAIProvider()

    raise ValueError(f"Unknown AI_PROVIDER '{settings.AI_PROVIDER}'. Supported: 'groq', 'gemini', 'mock'.")
