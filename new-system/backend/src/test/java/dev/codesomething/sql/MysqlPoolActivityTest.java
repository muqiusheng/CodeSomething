package dev.codesomething.sql;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class MysqlPoolActivityTest {
    @Test void capacityPressureReclaimsOnlyIdleSandboxesAndWaitsForAnExclusiveSnapshot() throws Exception {
        var clock = new AtomicLong();
        var pool = new MysqlPoolActivity(clock::get, MysqlPoolActivity.DEFAULT_IDLE);
        pool.touch("idle");
        try (var workers = Executors.newSingleThreadExecutor(); var running = pool.hold("grading")) {
            clock.addAndGet(Duration.ofMinutes(10).toMillis());
            assertFalse(pool.reclaim("idle", false, () -> fail("Normal retention is 30 minutes")));
            assertFalse(workers.submit(() -> pool.reclaim("grading", true, () -> fail("Grading is active")))
                .get(2, TimeUnit.SECONDS));
            assertTrue(pool.reclaim("idle", true, () -> {
                assertTrue(pool.busy("idle"));
                assertFalse(assertDoesNotThrow(() ->
                    workers.submit(() -> pool.reclaim("idle", true, () -> fail("Snapshot is active")))
                        .get(2, TimeUnit.SECONDS)));
            }));
        }
        assertFalse(pool.reclaim("grading", true, () -> fail("Grading just finished")));
        assertFalse(pool.reclaim("idle", true, () -> fail("Snapshot just finished")));
    }

    @Test void editingAndAnInFlightOperationProtectTheirSandboxesFromAnIdleSweep() {
        var clock = new AtomicLong();
        var pool = new MysqlPoolActivity(clock::get, Duration.ofMinutes(30));
        pool.touch("idle");
        pool.touch("editing");
        try (var operation = pool.hold("running")) {
            clock.addAndGet(Duration.ofMinutes(29).toMillis());
            pool.touch("editing");
            clock.addAndGet(Duration.ofMinutes(2).toMillis());
            var stopped = new ArrayList<String>();
            for (String name : List.of("running", "editing", "idle"))
                pool.reclaim(name, false, () -> stopped.add(name));
            assertEquals(List.of("idle"), stopped);
        }
        assertFalse(pool.reclaim("running", false, () -> fail("Just completed")));
    }
}
