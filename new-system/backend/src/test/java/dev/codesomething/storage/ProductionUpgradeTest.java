package dev.codesomething.storage;

import java.nio.file.Path;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.sqlite.SQLiteDataSource;
import static org.junit.jupiter.api.Assertions.assertEquals;

class ProductionUpgradeTest {
    @Test
    void upgradesV29PrimaryAndLearnerDatabases(@TempDir Path directory) throws Exception {
        String owner = java.util.UUID.randomUUID().toString();
        Path primary = directory.resolve("codesomething.db");
        Path learner = directory.resolve("learners").resolve(owner + ".db");
        java.nio.file.Files.createDirectories(learner.getParent());
        for (Path file : java.util.List.of(primary, learner)) {
            var source = new SQLiteDataSource();
            source.setUrl("jdbc:sqlite:" + file);
            Flyway.configure().dataSource(source).target("29").load().migrate();
            var jdbc = new JdbcTemplate(source);
            jdbc.update("INSERT INTO site_announcements(id,title,content,category,status,created_at,updated_at) VALUES('legacy','Title','Body','notice','published','then','then')");
        }
        var storage = new LearningDataSource("jdbc:sqlite:" + primary, directory, true);
        assertEquals(2, LearningDataSource.migrations(storage.primary()).migrate().migrationsExecuted);
        for (String database : java.util.List.of("admin", owner)) {
            var jdbc = storage.learning(database);
            assertEquals("[]", jdbc.queryForObject("SELECT image_asset_ids FROM site_announcements WHERE id='legacy'", String.class));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM users WHERE avatar_asset_id IS NOT NULL", Integer.class));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM media_assets", Integer.class));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM announcement_reads", Integer.class));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version='30' AND success", Integer.class));
            assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM flyway_schema_history WHERE version='31' AND success", Integer.class));
            assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM learner_knowledge_notes", Integer.class));
            assertEquals("ok", jdbc.queryForObject("PRAGMA integrity_check", String.class));
        }
    }

    @Test
    void upgradesReleaseThatShippedBookmarksBeforeInteractiveLessons(@TempDir Path directory) {
        var source = new SQLiteDataSource();
        source.setUrl("jdbc:sqlite:" + directory.resolve("release.db"));
        Flyway.configure().dataSource(source).target("25.1").load().migrate();
        var jdbc = new JdbcTemplate(source);
        // Recreate the deployed 25.1 history, whose release artifact excluded V24.
        jdbc.execute("DROP TABLE interactive_module_unlocks");
        jdbc.execute("DROP TABLE interactive_lesson_progress");
        jdbc.execute("DROP TABLE interactive_learner_profile");
        jdbc.update("DELETE FROM flyway_schema_history WHERE version='24'");
        int previousChecksum = jdbc.queryForObject(
            "SELECT checksum FROM flyway_schema_history WHERE version='25.1'", Integer.class);

        LearningDataSource.migrations(source).migrate();
        assertEquals(0, LearningDataSource.migrations(source).migrate().migrationsExecuted);
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM interactive_learner_profile", Integer.class));
        assertEquals(previousChecksum, jdbc.queryForObject(
            "SELECT checksum FROM flyway_schema_history WHERE version='25.1'", Integer.class));
        assertEquals(1, jdbc.queryForObject(
            "SELECT count(*) FROM flyway_schema_history WHERE version='28.1' AND success", Integer.class));
    }
    @Test
    void legacySharedMailboxSurvivesMigration(@TempDir Path directory) {
        var source = new SQLiteDataSource();
        source.setUrl("jdbc:sqlite:" + directory.resolve("legacy.db"));
        Flyway.configure().dataSource(source).target("28.1").load().migrate();
        var jdbc = new JdbcTemplate(source);
        for (String name : java.util.List.of("first", "second"))
            jdbc.update("INSERT INTO users(id,username,password_hash,role,status,email,created_at,updated_at) VALUES(?,?, 'old','ROLE_STUDENT','active','Shared@example.test','then','then')", name, name);
        jdbc.update("INSERT INTO invitation_codes(code,created_by,max_uses,expires_at) VALUES('old','first',2,1)");
        jdbc.update("INSERT INTO invitation_registrations(code,user_id) VALUES('old','second')");
        LearningDataSource.migrations(source).migrate();
        assertEquals(2, jdbc.queryForObject("SELECT count(*) FROM users WHERE email_verified_at IS NULL", Integer.class));
        assertEquals(1, jdbc.queryForObject("SELECT count(*) FROM invitation_registrations WHERE code='old'", Integer.class));
        assertEquals("ok", jdbc.queryForObject("PRAGMA integrity_check", String.class));
        assertEquals(0, jdbc.queryForList("PRAGMA foreign_key_check").size());
    }
}
