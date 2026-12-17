package com.futurekart.auth.controller;

import com.futurekart.auth.entity.UserAccount;
import com.futurekart.auth.repository.UserAccountRepository;
import com.futurekart.auth.security.RolePermissions;
import com.futurekart.auth.service.AuthTokenService;
import com.futurekart.auth.service.JwtService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/users/customer-invitations")
public class CustomerInvitationController {
    private final UserAccountRepository users;
    private final JdbcTemplate jdbc;
    private final JwtService jwt;
    private final AuthTokenService tokens;

    public CustomerInvitationController(UserAccountRepository users, JdbcTemplate jdbc, JwtService jwt, AuthTokenService tokens) {
        this.users = users;
        this.jdbc = jdbc;
        this.jwt = jwt;
        this.tokens = tokens;
    }

    public record Invitation(@NotBlank String customer_id) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Map<String, String> invite(@RequestHeader("X-User-Id") String tenant,
                                      @RequestHeader("X-Actor-Id") String actor,
                                      @Valid @RequestBody Invitation body) {
        var caller = users.findById(actor);
        if (caller.isEmpty() || !caller.get().isActive() || !tenant.equals(caller.get().getTenantId())
                || !RolePermissions.ADMIN.equals(caller.get().getRole())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "An active organization administrator is required");
        }
        var customers = jdbc.queryForList("SELECT name, email FROM customers WHERE id = ? AND user_id = ? FOR UPDATE",
                body.customer_id(), tenant);
        if (customers.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Customer not found");
        var customer = customers.getFirst();
        if (!(customer.get("email") instanceof String email) || email.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Save an email on the customer record before inviting them");
        }
        var links = jdbc.queryForList("""
                SELECT account_id FROM customer_portal_accounts WHERE tenant_id = ? AND customer_id = ?
                """, tenant, body.customer_id());
        if (!links.isEmpty()) {
            String accountId = (String) links.getFirst().get("account_id");
            UserAccount account = users.findById(accountId).orElseThrow();
            if (account.isActive() || account.getLastLoginAt() != null) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "This customer already has a portal account");
            }
            tokens.revokeAllForUser(accountId, AuthTokenService.TYPE_CUSTOMER_INVITE);
            return invitation(account);
        }
        String login = email.trim().toLowerCase(Locale.ROOT);
        if (users.findByEmailIgnoreCase(login).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That email is already registered. Use a distinct customer email.");
        }

        UserAccount account = new UserAccount();
        account.setId(UUID.randomUUID().toString());
        account.setTenantId(tenant);
        account.setEmail(login);
        account.setFullName(String.valueOf(customer.get("name")));
        account.setPasswordHash(jwt.hashPassword(jwt.generateOpaqueToken()));
        account.setRole(RolePermissions.CUSTOMER);
        account.setActive(false);
        account.setEmailVerified(false);
        account.setCreatedAt(Instant.now().toString());
        users.saveAndFlush(account);
        jdbc.update("INSERT INTO customer_portal_accounts (tenant_id, customer_id, account_id) VALUES (?, ?, ?)",
                tenant, body.customer_id(), account.getId());
        return invitation(account);
    }

    private Map<String, String> invitation(UserAccount account) {
        return Map.of("account_id", account.getId(), "email", account.getEmail(),
                "invitation_token", tokens.issueToken(account.getId(), AuthTokenService.TYPE_CUSTOMER_INVITE, 24, null));
    }
}
