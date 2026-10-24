package huce.fit.ezticket_backend.support;

import huce.fit.ezticket_backend.service.mail.OrderMailService;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.mock.mockito.MockBean;

import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

/** Payment transaction tests keep document delivery outside their scope. */
public abstract class PaymentTestSupport extends VnpayTestSupport {
    @MockBean protected TicketPdfService pdf;
    @MockBean protected OrderMailService mail;

    @BeforeEach
    void documents() {
        when(pdf.generatePdf(anyLong())).thenReturn(new byte[] { 1, 2, 3 });
    }
}
