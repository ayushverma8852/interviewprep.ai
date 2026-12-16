package com.interviewprep;

import com.interviewprep.entity.User;
import com.interviewprep.security.JwtTokenProvider;
import com.interviewprep.security.UserPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import static org.junit.jupiter.api.Assertions.*;

class JwtSecurityTests {

    private JwtTokenProvider jwtTokenProvider;
    private final String secret = "test-only-jwt-signing-secret-key-with-at-least-64-characters-for-hs512-testing-0001";
    private final long expirationMs = 3600000; // 1 hour

    @BeforeEach
    void setUp() {
        jwtTokenProvider = new JwtTokenProvider(secret, expirationMs);
    }

    @Test
    void testGenerateAndValidateValidToken() {
        User user = new User("demouser", "demo@interviewprep.ai", "hash", "Demo User");
        user.setId(42L);
        UserPrincipal principal = UserPrincipal.create(user);
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        String token = jwtTokenProvider.generateToken(auth);

        assertNotNull(token);
        assertTrue(jwtTokenProvider.validateToken(token));
        assertEquals(42L, jwtTokenProvider.getUserIdFromJWT(token));
    }

    @Test
    void testValidateMalformedTokenFails() {
        String malformedToken = "invalid.token.structure";
        assertFalse(jwtTokenProvider.validateToken(malformedToken));
    }

    @Test
    void testValidateExpiredTokenFails() {
        // Expired provider with 0ms expiration
        JwtTokenProvider expiredProvider = new JwtTokenProvider(secret, -1000);
        User user = new User("expiredUser", "exp@test.com", "hash", "Expired");
        user.setId(99L);
        UserPrincipal principal = UserPrincipal.create(user);
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        String token = expiredProvider.generateToken(auth);
        assertFalse(jwtTokenProvider.validateToken(token));
    }

    @Test
    void testValidateTamperedOrWrongSecretTokenFails() {
        User user = new User("tamperUser", "tamper@test.com", "hash", "Tamper");
        user.setId(77L);
        UserPrincipal principal = UserPrincipal.create(user);
        Authentication auth = new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities());

        String validToken = jwtTokenProvider.generateToken(auth);
        String tamperedToken = validToken.substring(0, validToken.length() - 2) + "xx";
        assertFalse(jwtTokenProvider.validateToken(tamperedToken));

        JwtTokenProvider otherSecretProvider = new JwtTokenProvider(
            "9999999999999999999999999999999999999999999999999999999999999999",
            expirationMs
        );
        String otherToken = otherSecretProvider.generateToken(auth);
        assertFalse(jwtTokenProvider.validateToken(otherToken));
    }

    @Test
    void testMissingShortOrPlaceholderSecretFailsValidation() {
        assertThrows(IllegalArgumentException.class, () -> new JwtTokenProvider(null, expirationMs));
        assertThrows(IllegalArgumentException.class, () -> new JwtTokenProvider("too-short", expirationMs));
        assertThrows(
            IllegalArgumentException.class,
            () -> new JwtTokenProvider("replace_with_a_secure_random_256_bit_secret_key_at_least_32_chars", expirationMs)
        );
    }
}
