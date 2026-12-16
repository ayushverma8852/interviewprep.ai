package com.interviewprep.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

@Component
public class JwtTokenProvider {

    private static final Logger logger = LoggerFactory.getLogger(JwtTokenProvider.class);

    private final SecretKey key;
    private final long expirationMs;

    public JwtTokenProvider(
        @Value("${app.jwt.secret}") String secret,
        @Value("${app.jwt.expiration-ms:86400000}") long expirationMs
    ) {
        String normalized = secret != null ? secret.trim() : "";
        String lower = normalized.toLowerCase();
        if (normalized.length() < 32
            || lower.startsWith("replace_with_")
            || lower.startsWith("your_256_bit_")
            || lower.contains("secret_key_here")
            || lower.equals("changeme")) {
            throw new IllegalArgumentException(
                "JWT secret key must be configured via JWT_SECRET and be a non-placeholder secret of at least 256 bits (32 characters)."
            );
        }
        this.key = Keys.hmacShaKeyFor(normalized.getBytes(StandardCharsets.UTF_8));
        this.expirationMs = expirationMs;
    }

    public String generateToken(Authentication authentication) {
        UserPrincipal userPrincipal = (UserPrincipal) authentication.getPrincipal();
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + expirationMs);

        return Jwts.builder()
            .subject(Long.toString(userPrincipal.getId()))
            .claim("username", userPrincipal.getUsername())
            .claim("email", userPrincipal.getEmail())
            .issuedAt(now)
            .expiration(expiryDate)
            .signWith(key)
            .compact();
    }

    public Long getUserIdFromJWT(String token) {
        Claims claims = Jwts.parser()
            .verifyWith(key)
            .build()
            .parseSignedClaims(token)
            .getPayload();

        return Long.parseLong(claims.getSubject());
    }

    public boolean validateToken(String authToken) {
        try {
            Claims claims = Jwts.parser().verifyWith(key).build().parseSignedClaims(authToken).getPayload();
            String subject = claims.getSubject();
            if (subject == null || subject.isBlank()) {
                return false;
            }
            long userId = Long.parseLong(subject);
            return userId > 0;
        } catch (JwtException | IllegalArgumentException ex) {
            logger.warn("Invalid, expired, or malformed JWT token: {}", ex.getMessage());
        }
        return false;
    }
}
