package com.futurekart.auth.service;

import com.futurekart.auth.entity.AuthToken;
import com.futurekart.auth.repository.AuthTokenRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthTokenService {

    public static final String TYPE_REFRESH = "REFRESH";
    public static final String TYPE_EMAIL_VERIFY = "EMAIL_VERIFY";
    public static final String TYPE_PASSWORD_RESET = "PASSWORD_RESET";
    public static final String TYPE_DRIVER_INVITE = "DRIVER_INVITE";
    public static final String TYPE_CUSTOMER_INVITE = "CUSTOMER_INVITE";

    private final AuthTokenRepository tokenRepo;
    private final JwtService jwtService;

    public AuthTokenService(AuthTokenRepository tokenRepo, JwtService jwtService) {
        this.tokenRepo = tokenRepo;
        this.jwtService = jwtService;
    }

    @Transactional
    public String issueToken(String userId, String tokenType, long ttlHours, String userAgent) {
        String raw = jwtService.generateOpaqueToken();
        Instant now = Instant.now();
        AuthToken tok = new AuthToken();
        tok.setId(UUID.randomUUID().toString());
        tok.setUserId(userId);
        tok.setTokenHash(JwtService.sha256Hex(raw));
        tok.setTokenType(tokenType);
        tok.setExpiresAt(now.plus(ttlHours, ChronoUnit.HOURS).toString());
        tok.setRevoked(false);
        tok.setUserAgent(userAgent != null && userAgent.length() > 250 ? userAgent.substring(0, 250) : userAgent);
        tok.setCreatedAt(now.toString());
        tokenRepo.save(tok);
        return raw;
    }

    public Optional<AuthToken> findValidToken(String rawToken, String tokenType) {
        if (rawToken == null || rawToken.isBlank()) return Optional.empty();
        String hash = JwtService.sha256Hex(rawToken.trim());
        return tokenRepo.findByTokenHashAndTokenType(hash, tokenType)
                .filter(t -> !t.isRevoked())
                .filter(t -> Instant.parse(t.getExpiresAt()).isAfter(Instant.now()));
    }

    @Transactional
    public Optional<AuthToken> lockInvitation(String rawToken, String type) {
        return tokenRepo.lockByHashAndType(JwtService.sha256Hex(rawToken.trim()), type)
                .filter(t -> !t.isRevoked() && Instant.parse(t.getExpiresAt()).isAfter(Instant.now()));
    }

    @Transactional
    public void revokeToken(AuthToken token) {
        token.setRevoked(true);
        tokenRepo.save(token);
    }

    @Transactional
    public void revokeAllForUser(String userId, String tokenType) {
        List<AuthToken> tokens = tokenRepo.findByUserIdAndTokenTypeAndRevokedFalseOrderByCreatedAtDesc(userId, tokenType);
        if (!tokens.isEmpty()) {
            tokens.forEach(t -> t.setRevoked(true));
            tokenRepo.saveAll(tokens);
        }
    }

    public List<AuthToken> activeRefreshSessions(String userId) {
        Instant now = Instant.now();
        return tokenRepo.findByUserIdAndTokenTypeAndRevokedFalseOrderByCreatedAtDesc(userId, TYPE_REFRESH)
                .stream()
                .filter(t -> Instant.parse(t.getExpiresAt()).isAfter(now))
                .toList();
    }

    @Transactional
    public boolean revokeSessionById(String sessionId, String userId) {
        Optional<AuthToken> opt = tokenRepo.findById(sessionId);
        if (opt.isEmpty() || !opt.get().getUserId().equals(userId)) {
            return false;
        }
        AuthToken tok = opt.get();
        tok.setRevoked(true);
        tokenRepo.save(tok);
        return true;
    }
}
