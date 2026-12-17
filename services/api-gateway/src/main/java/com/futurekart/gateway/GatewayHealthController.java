package com.futurekart.gateway;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.util.Map;

@RestController
public class GatewayHealthController {

    @GetMapping({"/health", "/api/health"})
    public Mono<Map<String, Object>> health() {
        return Mono.just(Map.of(
                "status", "healthy",
                "service", "api-gateway"
        ));
    }
}
