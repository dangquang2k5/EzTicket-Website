package huce.fit.ezticket_backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class EzticketBackendApplication {

	public static void main(String[] args) {
		var context = SpringApplication.run(EzticketBackendApplication.class, args);
		if (context.getEnvironment().containsProperty("app.import.ticketbox-file")) context.close();
	}

}
