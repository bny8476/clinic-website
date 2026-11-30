package com.healthcare.clinic.config;

import com.healthcare.clinic.health.HealthController;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.flywaydb.core.Flyway;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;

@Component
@org.springframework.context.annotation.Profile({"render", "prod", "production", "default", "dev"})
@RequiredArgsConstructor
@Slf4j
public class ProductionFlywayRunner implements ApplicationRunner {

    @Qualifier("clinicDataSource")
    private final DataSource clinicDataSource;

    @Qualifier("clinicFlyway")
    private final Flyway clinicFlyway;

    private final FlywayConfig flywayConfig;
    private final Environment env;

    @Override
    public void run(ApplicationArguments args) {
        if (!Boolean.parseBoolean(env.getProperty("spring.flyway.enabled", "true"))) {
            log.info("Flyway migration is disabled by configuration (spring.flyway.enabled=false).");
            HealthController.markReady();
            return;
        }

        log.info("=================================================");
        log.info("Starting background database migration...");
        log.info("=================================================");
        boolean isH2 = false;
        try {
            // Ensure H2 PostgreSQL compatibility domains exist if running on H2
            try (java.sql.Connection conn = clinicDataSource.getConnection();
                 java.sql.Statement stmt = conn.createStatement()) {
                if (conn.getMetaData().getURL().contains("jdbc:h2")) {
                    isH2 = true;
                    stmt.execute("CREATE DOMAIN IF NOT EXISTS JSONB AS JSON");
                    stmt.execute("CREATE DOMAIN IF NOT EXISTS TIMESTAMPTZ AS TIMESTAMP WITH TIME ZONE");
                }
            } catch (Exception e) {
                log.warn("H2 domain check note: {}", e.getMessage());
            }

            flywayConfig.migrateWithRetry(clinicFlyway, "clinic");

            log.info("=================================================");
            log.info("Database migration completed successfully.");
            log.info("=================================================");
            HealthController.markReady();
        } catch (Exception e) {
            log.error("=================================================");
            log.error("Database migration note/error: {}", e.getMessage());
            log.error("=================================================");
            if (isH2) {
                log.warn("H2 fallback migration failed, continuing with Hibernate schema: {}", e.getMessage());
                HealthController.markReady();
            } else {
                throw new IllegalStateException("Database migration failed. Application cannot continue.", e);
            }
        }
    }
}
