package com.futurekart.auth.repository;

import com.futurekart.auth.entity.AuthToken;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface AuthTokenRepository extends JpaRepository<AuthToken, String> {
    Optional<AuthToken> findByTokenHashAndTokenType(String tokenHash, String tokenType);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM AuthToken t WHERE t.tokenHash = :hash AND t.tokenType = :type")
    Optional<AuthToken> lockByHashAndType(String hash, String type);
    List<AuthToken> findByUserIdAndTokenTypeAndRevokedFalseOrderByCreatedAtDesc(String userId, String tokenType);
    List<AuthToken> findByUserIdAndRevokedFalse(String userId);
}
