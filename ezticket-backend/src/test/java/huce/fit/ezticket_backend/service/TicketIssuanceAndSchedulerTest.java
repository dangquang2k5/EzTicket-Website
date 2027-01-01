package huce.fit.ezticket_backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.event.OrderPaidEvent;
import huce.fit.ezticket_backend.event.TicketIssuanceListener;
import huce.fit.ezticket_backend.event.TicketsReadyEvent;
import huce.fit.ezticket_backend.service.booking.OrderExpiryScheduler;
import huce.fit.ezticket_backend.service.booking.OrderExpiryService;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;

class TicketIssuanceAndSchedulerTest {

    @Test
    void onOrderPaid_onePdfFails_publishesOnlySuccessfulTicketIds() {
        TicketsService ticketsService = mock(TicketsService.class);
        TicketPdfService pdfService = mock(TicketPdfService.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);
        TicketIssuanceListener listener = new TicketIssuanceListener(ticketsService, pdfService, publisher);

        Ticket t1 = Ticket.builder().id(101L).build();
        Ticket t2 = Ticket.builder().id(102L).build();
        when(ticketsService.findIssuedTickets(55L)).thenReturn(List.of(t1, t2));
        doThrow(new RuntimeException("disk error")).when(pdfService).generatePdf(101L);

        listener.onOrderPaid(new OrderPaidEvent(55L, "buyer@ezticket.vn", "Nguyen Van A"));

        verify(pdfService).generatePdf(102L);
        ArgumentCaptor<TicketsReadyEvent> eventCaptor = ArgumentCaptor.forClass(TicketsReadyEvent.class);
        verify(publisher).publishEvent(eventCaptor.capture());
        assertThat(eventCaptor.getValue().orderId()).isEqualTo(55L);
        assertThat(eventCaptor.getValue().ticketIds()).containsExactly(102L);
        assertThat(eventCaptor.getValue().recipientEmail()).isEqualTo("buyer@ezticket.vn");
        assertThat(eventCaptor.getValue().recipientName()).isEqualTo("Nguyen Van A");
    }

    @Test
    void onOrderPaid_noIssuedTickets_skipsPdfAndNotification() throws Exception {
        TicketsService ticketsService = mock(TicketsService.class);
        TicketPdfService pdfService = mock(TicketPdfService.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);
        TicketIssuanceListener listener = new TicketIssuanceListener(ticketsService, pdfService, publisher);

        when(ticketsService.findIssuedTickets(88L)).thenReturn(List.of());
        listener.onOrderPaid(new OrderPaidEvent(88L));
        verify(publisher, never()).publishEvent(any());
        verify(pdfService, never()).generatePdf(any());
    }

    @Test
    void onOrderPaid_ticketLookupFails_skipsPdfAndNotification() throws Exception {
        TicketsService ticketsService = mock(TicketsService.class);
        TicketPdfService pdfService = mock(TicketPdfService.class);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);
        TicketIssuanceListener listener = new TicketIssuanceListener(ticketsService, pdfService, publisher);
        when(ticketsService.findIssuedTickets(89L)).thenThrow(new RuntimeException("db error"));
        listener.onOrderPaid(new OrderPaidEvent(89L));

        verify(publisher, never()).publishEvent(any());
        verify(pdfService, never()).generatePdf(any());
    }

    @Test
    void idleScanSkipsBothWriteTransactions() {
        var expiry = mock(OrderExpiryService.class);
        when(expiry.dueWork()).thenReturn(mock(OrderRepository.DueWork.class));
        new OrderExpiryScheduler(expiry).scan();
        verify(expiry, never()).expireOverdueHolds();
        verify(expiry, never()).syncPastShowingsAndEvents();
    }

    @Test
    void scan_scheduledRun_expiresHoldsAndSynchronizesPastEvents() {
        OrderExpiryService expiryService = mock(OrderExpiryService.class);
        var due = mock(OrderRepository.DueWork.class);
        when(expiryService.dueWork()).thenReturn(due);
        when(due.getHolds()).thenReturn(true);
        when(due.getSchedules()).thenReturn(true);
        OrderExpiryScheduler scheduler = new OrderExpiryScheduler(expiryService);

        scheduler.scan();

        verify(expiryService).expireOverdueHolds();
        verify(expiryService).syncPastShowingsAndEvents();
    }
}
