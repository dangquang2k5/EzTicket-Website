package huce.fit.ezticket_backend.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.service.importer.TicketboxImportService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import java.nio.file.Files;
import java.nio.file.Path;

@Component @Slf4j @RequiredArgsConstructor
@ConditionalOnProperty(name = "app.import.ticketbox-file")
public class TicketboxImportRunner implements CommandLineRunner {
    private final TicketboxImportService importer;
    private final ObjectMapper mapper;
    @Value("${app.import.ticketbox-file}") private String filename;

    @Override public void run(String... args) throws Exception {
        try (var input = Files.newInputStream(Path.of(filename))) {
            var report = importer.importData(mapper.readTree(input));
            for (String warning : report.warnings()) log.warn("Ticketbox import: {}", warning);
            log.info("TICKETBOX_IMPORT_OK events={} organizers={} showings={} ticketTypes={} warnings={}",
                    report.events(), report.organizers(), report.showings(), report.ticketTypes(), report.warnings().size());
        }
    }
}
