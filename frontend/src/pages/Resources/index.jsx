import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, ExternalLink, Search, Play, RotateCcw, Sparkles, Info, SlidersHorizontal } from 'lucide-react';
import { useInterview } from '../../context/InterviewContext';
import { historyService } from '../../services/historyService';
import PageHeader from '../../components/common/PageHeader';
import Card from '../../components/common/Card';
import Badge from '../../components/common/Badge';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import FormInput from '../../components/common/FormInput';
import HorizontalSlider from '../../components/common/HorizontalSlider';

const CATEGORIES = [
  'All',
  'Java',
  'Python',
  'JavaScript',
  'React',
  'Spring Boot',
  'SQL',
  'DSA & System Design',
  'Behavioral / HR',
];

const CATEGORY_IMAGES = {
  Java: '/images/track-systems.jpg',
  'Spring Boot': '/images/track-systems.jpg',
  Python: '/images/track-python.jpg',
  JavaScript: '/images/auth-showcase.jpg',
  React: '/images/hero-studio.jpg',
  SQL: '/images/track-database.jpg',
  'DSA & System Design': '/images/track-database.jpg',
  'Behavioral / HR': '/images/auth-showcase.jpg',
};

const RESOURCES_CATALOG = [
  {
    id: 'java-learn',
    category: 'Java',
    practiceTech: 'Java',
    title: 'Dev.java — Official Java Language & Platform Guides',
    source: 'Oracle / Dev.java',
    level: 'Beginner to Intermediate',
    description:
      'Official tutorials covering OOP principles, records, generics, lambdas, and modern Java platform features.',
    url: 'https://dev.java/learn/',
  },
  {
    id: 'java-collections',
    category: 'Java',
    practiceTech: 'Java',
    title: 'Java Collections Framework Tutorial',
    source: 'Oracle Java Docs',
    level: 'Intermediate',
    description:
      'Detailed documentation on List, Set, Map implementations, HashMap internals, and concurrency utilities.',
    url: 'https://docs.oracle.com/javase/tutorial/collections/',
  },
  {
    id: 'spring-guides',
    category: 'Spring Boot',
    practiceTech: 'Spring Boot',
    title: 'Spring Boot Official Getting Started Guides',
    source: 'Spring.io',
    level: 'Intermediate',
    description:
      'Practical guides for building REST APIs, Spring Security JWT filters, and Spring Data JPA layers.',
    url: 'https://spring.io/guides',
  },
  {
    id: 'python-tutorial',
    category: 'Python',
    practiceTech: 'Python',
    title: 'Official Python 3 Documentation & Tutorial',
    source: 'Python.org',
    level: 'Beginner to Intermediate',
    description:
      'Core language reference covering data structures, comprehensions, decorators, and generators.',
    url: 'https://docs.python.org/3/tutorial/',
  },
  {
    id: 'python-asyncio',
    category: 'Python',
    practiceTech: 'Python',
    title: 'Python Asyncio & Concurrency Documentation',
    source: 'Python.org',
    level: 'Advanced',
    description:
      'Reference on coroutines, event loops, tasks, and synchronization primitives in Python.',
    url: 'https://docs.python.org/3/library/asyncio.html',
  },
  {
    id: 'js-mdn-guide',
    category: 'JavaScript',
    practiceTech: 'JavaScript',
    title: 'MDN JavaScript Guide',
    source: 'MDN Web Docs',
    level: 'Beginner to Intermediate',
    description:
      'Authoritative reference on closures, prototypes, promises, async/await, and ES modules.',
    url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide',
  },
  {
    id: 'js-event-loop',
    category: 'JavaScript',
    practiceTech: 'JavaScript',
    title: 'JavaScript Concurrency Model & Event Loop',
    source: 'MDN Web Docs',
    level: 'Intermediate',
    description:
      'Clear explanation of the call stack, microtask queue, macrotasks, and non-blocking execution.',
    url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop',
  },
  {
    id: 'react-learn',
    category: 'React',
    practiceTech: 'React',
    title: 'React Official Learning Documentation',
    source: 'react.dev',
    level: 'Beginner to Intermediate',
    description:
      'Modern component patterns, state management, rendering lifecycle, and effect synchronization.',
    url: 'https://react.dev/learn',
  },
  {
    id: 'react-hooks',
    category: 'React',
    practiceTech: 'React',
    title: 'Built-in React Hooks API Reference',
    source: 'react.dev',
    level: 'Intermediate',
    description:
      'Detailed specification for useState, useEffect, useCallback, useMemo, useRef, and custom hooks.',
    url: 'https://react.dev/reference/react/hooks',
  },
  {
    id: 'sql-mysql-opt',
    category: 'SQL',
    practiceTech: 'SQL',
    title: 'MySQL Optimization & Indexing Reference',
    source: 'MySQL Documentation',
    level: 'Intermediate to Advanced',
    description:
      'Official guide on B-Tree indexes, EXPLAIN query plans, join optimization, and InnoDB locking.',
    url: 'https://dev.mysql.com/doc/refman/8.0/en/optimization.html',
  },
  {
    id: 'sql-transactions',
    category: 'SQL',
    practiceTech: 'SQL',
    title: 'ACID Properties & Transaction Isolation Levels',
    source: 'PostgreSQL Documentation',
    level: 'Intermediate',
    description:
      'Clear technical reference on Read Committed, Repeatable Read, Serializable, and MVCC concurrency control.',
    url: 'https://www.postgresql.org/docs/current/transaction-iso.html',
  },
  {
    id: 'system-design-arch',
    category: 'DSA & System Design',
    practiceTech: 'Java',
    title: 'Microsoft Azure Cloud Architecture & Distributed Patterns',
    source: 'Microsoft Learn Architecture Center',
    level: 'Advanced',
    description:
      'Reference catalog of caching, circuit breaker, load balancing, sharding, and CQRS design patterns.',
    url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/',
  },
  {
    id: 'dsa-visualizations',
    category: 'DSA & System Design',
    practiceTech: 'Python',
    title: 'NeetCode Roadmap — Core Data Structures & Algorithms',
    source: 'NeetCode',
    level: 'Beginner to Advanced',
    description:
      'Structured topic progression covering arrays, sliding window, trees, graphs, and dynamic programming.',
    url: 'https://neetcode.io/roadmap',
  },
  {
    id: 'behavioral-star',
    category: 'Behavioral / HR',
    practiceTech: 'Java',
    title: 'STAR Method Framework for Behavioral Interviews',
    source: 'MIT Career Advising',
    level: 'All Levels',
    description:
      'Practical guide to structuring Situation, Task, Action, and Measurable Result responses clearly.',
    url: 'https://capd.mit.edu/resources/the-star-method-for-behavioral-interviews/',
  },
  {
    id: 'python-decorator-caching',
    category: 'Python',
    practiceTech: 'Python',
    title: 'Python functools — Decorator Caching & Memoization',
    source: 'Python.org',
    level: 'Intermediate',
    description:
      'Official guide covering @lru_cache, @cache, @wraps, higher-order functions, and decorator caching strategies.',
    keywords: ['Decorator Caching', 'memoization', 'lru_cache', 'functools'],
    url: 'https://docs.python.org/3/library/functools.html',
  },
  {
    id: 'python-gil-parallelism',
    category: 'Python',
    practiceTech: 'Python',
    title: 'Python GIL, Threading & Multiprocessing Parallelism',
    source: 'Python.org',
    level: 'Intermediate to Advanced',
    description:
      'Reference on Global Interpreter Lock (GIL) constraints, I/O concurrency vs. CPU parallelism, and process pools.',
    keywords: ['GIL and Parallelism', 'Global Interpreter Lock', 'multiprocessing', 'concurrency'],
    url: 'https://docs.python.org/3/library/multiprocessing.html',
  },
  {
    id: 'python-mutable-defaults',
    category: 'Python',
    practiceTech: 'Python',
    title: 'Python FAQ — Mutable Default Arguments & Shared State',
    source: 'Python.org',
    level: 'Beginner to Intermediate',
    description:
      'Official explanation of why mutable default arguments persist across calls and how to fix them with None sentinels.',
    keywords: ['Mutable Default Arguments', 'default values', 'gotchas'],
    url: 'https://docs.python.org/3/faq/programming.html#why-are-default-values-shared-between-objects',
  },
  {
    id: 'performance-debugging',
    category: 'DSA & System Design',
    practiceTech: 'Python',
    title: 'Performance Debugging, Profiling & Bottleneck Analysis',
    source: 'Python.org / Profiling Docs',
    level: 'Intermediate to Advanced',
    description:
      'Techniques for isolating runtime latency hotspots, CPU/memory profiling with cProfile, and performance debugging.',
    keywords: ['Performance Debugging', 'cProfile', 'profiling', 'bottleneck'],
    url: 'https://docs.python.org/3/library/profile.html',
  },
  {
    id: 'team-coding-standards',
    category: 'Behavioral / HR',
    practiceTech: 'Java',
    title: 'Google Engineering Style Guides — Team Coding Standards',
    source: 'Google Open Source',
    level: 'All Levels',
    description:
      'Engineering leadership standards for code readability, review influence, conventions, and team coding standards.',
    keywords: ['Team Influence & Coding Standards', 'code review', 'leadership', 'conventions'],
    url: 'https://google.github.io/styleguide/',
  },
  {
    id: 'java-exception-handling',
    category: 'Java',
    practiceTech: 'Java',
    title: 'Java Exception Handling, Checked Exceptions & Try-With-Resources',
    source: 'Oracle Java Docs',
    level: 'Beginner to Intermediate',
    description:
      'Official guide on Exception Handling hierarchy, checked vs. unchecked exceptions, custom exceptions, and try-with-resources.',
    keywords: ['Exception Handling', 'Checked vs Unchecked', 'try-with-resources', 'custom exceptions'],
    url: 'https://docs.oracle.com/javase/tutorial/essential/exceptions/',
  },
  {
    id: 'python-exception-handling',
    category: 'Python',
    practiceTech: 'Python',
    title: 'Python Errors & Exception Handling Tutorial',
    source: 'Python.org',
    level: 'Beginner to Intermediate',
    description:
      'Official reference on Python Exception Handling with try/except/else/finally, raising exceptions, exception chaining, and custom errors.',
    keywords: ['Exception Handling', 'try except finally', 'custom exceptions', 'raise'],
    url: 'https://docs.python.org/3/tutorial/errors.html',
  },
  {
    id: 'spring-exception-handling',
    category: 'Spring Boot',
    practiceTech: 'Spring Boot',
    title: 'Spring REST Exception Handling (@ExceptionHandler & @ControllerAdvice)',
    source: 'Spring.io',
    level: 'Intermediate',
    description:
      'Official guide to centralized Spring Boot Exception Handling using @RestControllerAdvice, @ExceptionHandler, and RFC 9457 ProblemDetails.',
    keywords: ['Exception Handling', '@ControllerAdvice', '@ExceptionHandler', 'ProblemDetails'],
    url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-exceptionhandler.html',
  },
  {
    id: 'js-exception-handling',
    category: 'JavaScript',
    practiceTech: 'JavaScript',
    title: 'MDN JavaScript Control Flow & Error / Exception Handling',
    source: 'MDN Web Docs',
    level: 'Beginner to Intermediate',
    description:
      'Authoritative guide on synchronous and async Exception Handling with try/catch/finally, Error objects, and Promise rejections.',
    keywords: ['Exception Handling', 'try catch', 'Error', 'async await'],
    url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Control_flow_and_error_handling',
  },
  {
    id: 'java-jvm-gc',
    category: 'Java',
    practiceTech: 'Java',
    title: 'JVM Memory & Garbage Collection Tuning Guide (HotSpot)',
    source: 'Oracle Java 21 Docs',
    level: 'Intermediate to Advanced',
    description:
      'Official HotSpot guide covering JVM Memory & Garbage Collection architecture, Young/Old generations, Metaspace, G1GC, ZGC, and memory leak profiling.',
    keywords: ['JVM Memory & Garbage Collection', 'JVM Memory', 'Garbage Collection', 'G1GC', 'ZGC', 'Metaspace', 'Heap'],
    url: 'https://docs.oracle.com/en/java/javase/21/gctuning/',
  },
  {
    id: 'java-multithreading-concurrency',
    category: 'Java',
    practiceTech: 'Java',
    title: 'Java Multithreading & Concurrency Tutorial (Threads, Locks & Executors)',
    source: 'Oracle Java Docs',
    level: 'Intermediate to Advanced',
    description:
      'Official guide on Java Multithreading & Concurrency: thread lifecycle, synchronized monitors, ReentrantLock, ExecutorService, CompletableFuture, and happens-before semantics.',
    keywords: ['Multithreading & Concurrency', 'Multithreading', 'Concurrency', 'ExecutorService', 'CompletableFuture', 'Java Memory Model'],
    url: 'https://docs.oracle.com/javase/tutorial/essential/concurrency/',
  },
];

export default function Resources() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { history } = useInterview();

  const initialCat = searchParams.get('category');
  const validInitialCat = CATEGORIES.includes(initialCat) ? initialCat : 'All';

  const [selectedCategory, setSelectedCategory] = useState(validInitialCat);
  const [searchQuery, setSearchQuery] = useState('');
  const [weakTopics, setWeakTopics] = useState([]);

  useEffect(() => {
    let mounted = true;
    historyService
      .getPerformanceAnalytics()
      .then((res) => {
        if (mounted && Array.isArray(res?.weakTopics)) {
          setWeakTopics(res.weakTopics);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [history.length]);

  useEffect(() => {
    const paramCat = searchParams.get('category');
    if (paramCat && CATEGORIES.includes(paramCat)) {
      setSelectedCategory(paramCat);
    }
  }, [searchParams]);

  const handleCategoryChange = (category) => {
    setSelectedCategory(category);
    if (category === 'All') {
      setSearchParams({});
    } else {
      setSearchParams({ category });
    }
  };

  const filteredResources = RESOURCES_CATALOG.filter((item) => {
    const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return matchesCat;

    const searchableText = [
      item.title,
      item.description,
      item.category,
      item.source,
      ...(item.keywords || []),
    ]
      .join(' ')
      .toLowerCase();

    const tokens = q.split(/\s+/).filter((t) => t.length > 1 && t !== 'and');
    const matchesSearch =
      searchableText.includes(q) ||
      (tokens.length > 0 && tokens.every((token) => searchableText.includes(token)));
    return matchesCat && matchesSearch;
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Study Resources"
        description="Official documentation and interview guides paired with your backend practice recommendations."
        actions={
          <Link to="/start-interview">
            <Button variant="primary" size="sm" icon={Play}>
              Start Practice Interview
            </Button>
          </Link>
        }
      />

      {/* Amazon-Style Horizontal Category Pill Slider */}
      <div className="bg-white dark:bg-[#18202B] rounded-lg border border-[#D5D9D9] dark:border-slate-700 p-2.5 shadow-card">
        <HorizontalSlider scrollAmount={280} arrowSize="sm" ariaLabel="Resource categories" trackClassName="gap-2">
          {CATEGORIES.map((category) => {
            const isActive = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => handleCategoryChange(category)}
                className={`px-3.5 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? 'border-[#007185] bg-[#EDFDFF] text-[#0F1111] ring-1 ring-[#007185] dark:border-[#FFD814] dark:bg-[#232F3E] dark:text-[#FFD814]'
                    : 'border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#0F141B] text-[#0F1111] dark:text-slate-200 hover:bg-[#F7FAFA]'
                }`}
              >
                {category}
              </button>
            );
          })}
        </HorizontalSlider>
      </div>

      {/* 2-Column Amazon Arrangement: Left Facets + Right Search & Resource Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-3 xl:col-span-2 lg:sticky lg:top-[152px] bg-white dark:bg-[#18202B] rounded-lg border border-[#D5D9D9] dark:border-slate-700 p-4 space-y-5 shadow-card">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-200 dark:border-slate-700">
            <span className="text-xs font-bold text-[#0F1111] dark:text-white flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#007185] dark:text-[#FEBD69]" />
              <span>Filter Guides</span>
            </span>
            {(selectedCategory !== 'All' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  handleCategoryChange('All');
                }}
                className="text-[11px] font-semibold text-[#007185] dark:text-sky-400 hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xs font-bold text-[#0F1111] dark:text-white mb-2">Department</h3>
            {CATEGORIES.map((category) => {
              const checked = selectedCategory === category;
              return (
                <label
                  key={category}
                  className="flex items-center gap-2 text-xs text-[#0F1111]/90 dark:text-slate-300 hover:text-[#C7511F] dark:hover:text-[#FFD814] cursor-pointer py-0.5"
                >
                  <input
                    type="radio"
                    name="resourceCategory"
                    checked={checked}
                    onChange={() => handleCategoryChange(category)}
                    className="accent-[#007185] dark:accent-[#FF9900] cursor-pointer"
                  />
                  <span className={checked ? 'font-bold text-[#0F1111] dark:text-[#FFD814]' : ''}>
                    {category}
                  </span>
                </label>
              );
            })}
          </div>

          {weakTopics.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2">
              <h3 className="text-xs font-bold text-[#0F1111] dark:text-white">
                Weak Areas to Review
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {weakTopics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => {
                      handleCategoryChange('All');
                      setSearchQuery(topic);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-800/70 px-2.5 py-1 text-[11px] font-semibold text-[#92400E] dark:text-[#FEBD69] hover:bg-amber-100 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{topic}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <div className="lg:col-span-9 xl:col-span-10 space-y-4">
          <div className="rounded-lg border border-[#D5D9D9] dark:border-slate-700 bg-white dark:bg-[#18202B] px-4 py-3 flex items-start gap-2.5 text-xs text-[#565959] dark:text-slate-300 shadow-card">
            <Info className="w-4 h-4 text-[#007185] dark:text-[#FEBD69] shrink-0 mt-0.5" />
            <span>
              <strong>Curated Reference Library:</strong> The guides below link to verified external official documentation (Oracle, Python.org, MDN, React, Spring.io, MySQL). Topic recommendations in the filter rail are pulled live from your evaluated backend interviews.
            </span>
          </div>

          <Card bodyClassName="p-3.5">
            <FormInput
              type="text"
              icon={Search}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documentation, topics, or sources..."
              aria-label="Search study resources"
            />
          </Card>

          {filteredResources.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No matching resources found"
              description="Try clearing your search query or selecting another technology category."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RotateCcw}
                  onClick={() => {
                    setSearchQuery('');
                    handleCategoryChange('All');
                  }}
                >
                  Reset Filters
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredResources.map((resource) => (
                <div
                  key={resource.id}
                  className="group overflow-hidden bg-white dark:bg-[#18202B] rounded-lg border border-[#D5D9D9] dark:border-slate-700 p-3 flex flex-col justify-between shadow-card hover:shadow-card-hover hover:border-[#007185] dark:hover:border-[#FFD814] transition-all"
                >
                  <div>
                    <div className="relative h-32 w-full rounded-md overflow-hidden bg-[#131921] mb-2.5">
                      <img
                        src={CATEGORY_IMAGES[resource.category] || '/images/hero-studio.jpg'}
                        alt=""
                        aria-hidden="true"
                        className="h-full w-full object-cover object-center opacity-90 transition-transform duration-500 group-hover:scale-105"
                      />
                      <Link
                        to={`/start-interview?tech=${encodeURIComponent(resource.practiceTech)}`}
                        title={`Practice ${resource.practiceTech}`}
                        aria-label={`Practice ${resource.practiceTech}`}
                        className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-[#FFD814] hover:bg-[#F7CA00] text-[#0F1111] border border-[#FCD200] shadow-md flex items-center justify-center"
                      >
                        <Play className="w-3 h-3 fill-current" />
                      </Link>
                    </div>

                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <Badge variant="navy" size="sm">
                        {resource.category}
                      </Badge>
                      <span className="text-[11px] font-medium text-[#565959] dark:text-slate-400">
                        {resource.level}
                      </span>
                    </div>

                    <h2 className="text-sm font-bold text-[#0F1111] dark:text-white leading-snug">
                      {resource.title}
                    </h2>
                    <p className="mt-1 text-xs text-[#565959] dark:text-slate-400 leading-relaxed line-clamp-3">
                      {resource.description}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#565959] dark:text-slate-400 truncate">
                      {resource.source}
                    </span>
                    <div className="flex items-center gap-3 shrink-0">
                      <Link
                        to={`/start-interview?tech=${encodeURIComponent(resource.practiceTech)}`}
                        className="text-xs font-semibold text-[#0F1111] dark:text-slate-200 hover:underline"
                      >
                        Practice
                      </Link>
                      <a
                        href={resource.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#007185] dark:text-sky-400 hover:text-[#C7511F] hover:underline"
                      >
                        <span>Open Guide</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
