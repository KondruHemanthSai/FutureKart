package com.futurekart.auth;

import com.futurekart.auth.entity.UserAccount;
import com.futurekart.auth.entity.UserProfile;
import com.futurekart.auth.repository.UserAccountRepository;
import com.futurekart.auth.repository.UserProfileRepository;
import com.futurekart.auth.security.RolePermissions;
import com.futurekart.auth.service.JwtService;
import com.futurekart.auth.service.TenantInitService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Instant;

@Configuration
@ConditionalOnProperty(name = "app.seed-demo", havingValue = "true")
public class DemoUserSeeder {

    @Bean
    CommandLineRunner seedDemoUser(
            UserAccountRepository userRepo,
            UserProfileRepository profileRepo,
            JwtService jwtService,
            TenantInitService tenantInitService
    ) {
        return args -> {
            String email = "demo@futurekart.com";
            String demoId = "11111111-1111-4111-8111-111111111111";
            String now = Instant.now().toString();

            UserAccount acc = userRepo.findByEmailIgnoreCase(email).orElseGet(() -> {
                UserAccount fresh = new UserAccount();
                fresh.setId(demoId);
                fresh.setTenantId(demoId);
                fresh.setEmail(email);
                fresh.setPasswordHash(jwtService.hashPassword("Demo@1234"));
                fresh.setFullName("Demo Store Manager");
                fresh.setRole(RolePermissions.ADMIN);
                fresh.setActive(true);
                fresh.setEmailVerified(true);
                fresh.setEmailVerifiedAt(now);
                fresh.setCreatedAt(now);
                return userRepo.save(fresh);
            });

            if (acc.getTenantId() == null || !acc.isEmailVerified()) {
                acc.setTenantId(acc.getId());
                acc.setRole(RolePermissions.ADMIN);
                acc.setActive(true);
                acc.setEmailVerified(true);
                if (acc.getEmailVerifiedAt() == null) acc.setEmailVerifiedAt(now);
                userRepo.save(acc);
            }

            if (profileRepo.findById(acc.getId()).isEmpty()) {
                UserProfile prof = new UserProfile();
                prof.setId(acc.getId());
                prof.setEmail(email);
                prof.setFullName("Demo Store Manager");
                prof.setBusinessName("FutureKart Store");
                prof.setCreatedAt(now);
                prof.setUpdatedAt(now);
                profileRepo.save(prof);
            }

            tenantInitService.ensureTenantSetup(acc.getTenantId(), "FutureKart Store", email);
        };
    }
}
