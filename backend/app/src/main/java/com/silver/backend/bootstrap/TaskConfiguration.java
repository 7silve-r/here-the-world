package com.silver.backend.bootstrap;

import com.silver.backend.business.auth.AuthService;
import com.silver.backend.business.media.MediaService;
import com.silver.backend.business.feed.QueryService;
import com.silver.backend.business.system.RequestControl;
import com.silver.backend.business.work.WorkService;
import com.silver.backend.infrastructure.MailGateway;
import com.silver.backend.infrastructure.TaskQueue;
import com.silver.backend.infrastructure.TransactionHelper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.Scheduled;

import java.util.Map;
import java.util.function.Consumer;

@Configuration
public class TaskConfiguration {
    private TaskQueue.Handler handler(String kind, Consumer<Map<String, Object>> action) {
        return handler(kind, action, payload -> {});
    }

    private TaskQueue.Handler handler(
            String kind, Consumer<Map<String, Object>> action, Consumer<Map<String, Object>> failure) {
        return new TaskQueue.Handler() {
            @Override
            public String kind() {
                return kind;
            }

            @Override
            public void execute(Map<String, Object> payload) {
                action.accept(payload);
            }

            @Override
            public void failed(Map<String, Object> payload) {
                failure.accept(payload);
            }
        };
    }

    @Bean
    SmartInitializingSingleton registerTasks(
            TaskQueue queue, MailGateway mail, AuthService auth, WorkService work, MediaService media) {
        return () -> {
          queue.register(
            handler(
                    "MAIL",
                    payload -> {
                        if (auth.mailStillRelevant(payload)) {
                            mail.send(
                                    (String) payload.get("email"),
                                    (String) payload.get("subject"),
                                    (String) payload.get("body"));
                        }
                    }
            )
          );
          queue.register(handler("PUBLISH", work::finishPublish, work::failPublish));
          queue.register(handler("ASSET", media::process, media::failProcessing));
        };
    }

    public static class ScheduledJobs {
        private static final Logger LOG = LoggerFactory.getLogger(ScheduledJobs.class);
        private final TaskQueue queue;
        private final AuthService auth;
        private final QueryService queries;
        private final RequestControl control;
        private final MediaService media;
        private final TransactionHelper tx;

        ScheduledJobs(TaskQueue queue, AuthService auth, QueryService queries,
                      RequestControl control, MediaService media, TransactionHelper tx) {
            this.queue = queue;
            this.auth = auth;
            this.queries = queries;
            this.control = control;
            this.media = media;
            this.tx = tx;
        }

        @Scheduled(fixedDelayString = "${htw.task-poll-ms:1000}")
        public void tasks() {
            queue.tick();
        }

        @Scheduled(fixedDelay = 3_600_000, initialDelay = 60_000)
        public void maintenance() {
            maintain("auth", auth::cleanup);
            maintain("feed", queries::cleanup);
            maintain("request-control", control::cleanup);
            maintain("media", media::cleanup);
            maintain("tasks", queue::cleanup);
            maintain("resource-locks", tx::cleanupLocks);
        }

        private void maintain(String stage, Runnable action) {
            try {
                action.run();
            } catch (RuntimeException failure) {
                LOG.error("Maintenance failed stage={}", stage, failure);
            }
        }
    }

    @Bean
    @ConditionalOnProperty(name = "htw.jobs-enabled", havingValue = "true", matchIfMissing = true)
    ScheduledJobs scheduledJobs(
            TaskQueue queue, AuthService auth, QueryService queries,
            RequestControl control, MediaService media, TransactionHelper tx
    ) {
        return new ScheduledJobs(queue, auth, queries, control, media, tx);
    }
}
