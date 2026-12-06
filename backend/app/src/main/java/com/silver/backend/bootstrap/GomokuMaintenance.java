package com.silver.backend.bootstrap;

import com.silver.backend.business.game.GomokuService;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "htw.jobs-enabled", havingValue = "true", matchIfMissing = true)
public class GomokuMaintenance {
    private static final Logger LOG = LoggerFactory.getLogger(GomokuMaintenance.class);
    private final GomokuService service;

    public GomokuMaintenance(GomokuService service) {
        this.service = service;
    }

    @Scheduled(fixedDelay = 30_000, initialDelay = 30_000)
    public void cleanup() {
        try {
            service.cleanup();
        } catch (RuntimeException failure) {
            LOG.error("Gomoku maintenance failed", failure);
        }
    }
}
