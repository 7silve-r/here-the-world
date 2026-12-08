package com.silver.backend;

import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.mail.autoconfigure.MailSenderAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mail.javamail.JavaMailSenderImpl;

import java.io.IOException;

import static org.junit.jupiter.api.Assertions.*;

class MailConfigurationTest {
    private ApplicationContextRunner context() {
        return new ApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(MailSenderAutoConfiguration.class))
                .withPropertyValues("SMTP_HOST=smtpdm.aliyun.com", "SMTP_USERNAME=sender@example.test",
                        "SMTP_PASSWORD=test-only-password", "SMTP_AUTH=true")
                .withInitializer(context -> {
                    try {
                        var sources = new YamlPropertySourceLoader()
                                .load("application", new ClassPathResource("application.yaml"));
                        sources.forEach(source -> context.getEnvironment().getPropertySources().addLast(source));
                    } catch (IOException error) {
                        throw new IllegalStateException(error);
                    }
                });
    }

    @Test
    void implicitTls() {
        context().withPropertyValues("SMTP_PORT=465", "SMTP_SSL=true", "SMTP_STARTTLS=false")
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    var sender = context.getBean(JavaMailSenderImpl.class);
                    assertEquals("smtpdm.aliyun.com", sender.getHost());
                    assertEquals(465, sender.getPort());
                    assertEquals("sender@example.test", sender.getUsername());
                    var properties = sender.getJavaMailProperties();
                    assertEquals("true", properties.getProperty("mail.smtp.ssl.enable"));
                    assertEquals("true", properties.getProperty("mail.smtp.ssl.checkserveridentity"));
                    assertEquals("false", properties.getProperty("mail.smtp.starttls.enable"));
                    assertEquals("true", properties.getProperty("mail.smtp.auth"));
                    assertEquals("5000", properties.getProperty("mail.smtp.timeout"));
                });
    }

    @Test
    void localDefaults() {
        context().run(context -> {
            assertNull(context.getStartupFailure());
            var sender = context.getBean(JavaMailSenderImpl.class);
            assertEquals(1025, sender.getPort());
            assertEquals("false", sender.getJavaMailProperties().getProperty("mail.smtp.ssl.enable"));
            assertEquals("false", sender.getJavaMailProperties().getProperty("mail.smtp.starttls.enable"));
        });
    }

    @Test
    void startTls() {
        context().withPropertyValues("SMTP_PORT=587", "SMTP_SSL=false", "SMTP_STARTTLS=true")
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    var sender = context.getBean(JavaMailSenderImpl.class);
                    assertEquals(587, sender.getPort());
                    assertEquals("false", sender.getJavaMailProperties().getProperty("mail.smtp.ssl.enable"));
                    assertEquals("true", sender.getJavaMailProperties().getProperty("mail.smtp.starttls.enable"));
                });
    }
}
