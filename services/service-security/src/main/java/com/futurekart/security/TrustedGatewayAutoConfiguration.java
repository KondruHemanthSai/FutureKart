package com.futurekart.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.core.Ordered;

@AutoConfiguration
@ConditionalOnProperty(name = "service-trust.token")
public class TrustedGatewayAutoConfiguration {
    @Bean
    FilterRegistrationBean<TrustedGatewayFilter> trustedGatewayFilter(
            @Value("${service-trust.token}") String serviceToken
    ) {
        FilterRegistrationBean<TrustedGatewayFilter> registration = new FilterRegistrationBean<>();
        registration.setFilter(new TrustedGatewayFilter(serviceToken));
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 20);
        registration.addUrlPatterns("/*");
        return registration;
    }
}
