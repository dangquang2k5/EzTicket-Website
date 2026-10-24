package huce.fit.ezticket_backend.service.admin;

import huce.fit.ezticket_backend.dto.admin.AdminAttendeeResponse;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.SpreadsheetVersion;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.streaming.SXSSFSheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import java.io.IOException;
import java.io.OutputStream;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;

/** Writes every matching ticket in bounded batches; user text is a string, never an Excel formula. */
@Service
@RequiredArgsConstructor
public class AdminAttendeeExcelService {
    private static final int BATCH_SIZE = 500;
    private static final String[] HEADERS = {"STT", "Mã vé", "Người giữ vé", "Người mua", "Email", "Số điện thoại",
            "Sự kiện", "Suất diễn", "Hạng vé", "Mã đơn hàng", "Đơn giá (VND)", "Trạng thái vé", "Giờ check-in", "Ngày thanh toán"};
    private final AdminReportRepository reports;
    private final Clock bookingClock;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public void write(AdminReportFilter filter, OutputStream output) throws IOException {
        SXSSFWorkbook book = new SXSSFWorkbook(100);
        book.setCompressTempFiles(true);
        try (book) {
            CellStyle header = book.createCellStyle();
            header.setFillForegroundColor(IndexedColors.DARK_GREEN.getIndex());
            header.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            Font font = book.createFont(); font.setBold(true); font.setColor(IndexedColors.WHITE.getIndex()); header.setFont(font);
            CellStyle currency = book.createCellStyle(); currency.setDataFormat(book.createDataFormat().getFormat("#,##0.00"));
            CellStyle date = book.createCellStyle(); date.setDataFormat(book.createDataFormat().getFormat("dd/mm/yyyy hh:mm"));
            int sheetNumber = 1, rowIndex = 1;
            SXSSFSheet sheet = sheet(book, sheetNumber, header);
            long afterId = 0, number = 0;
            while (true) {
                List<AdminAttendeeResponse> batch = reports.attendeeBatch(filter, afterId, BATCH_SIZE);
                if (batch.isEmpty()) break;
                for (AdminAttendeeResponse ticket : batch) {
                    if (rowIndex >= SpreadsheetVersion.EXCEL2007.getMaxRows()) {
                        finish(sheet, rowIndex - 1); sheet = sheet(book, ++sheetNumber, header); rowIndex = 1;
                    }
                    Row row = sheet.createRow(rowIndex++);
                    row.createCell(0).setCellValue(++number);
                    string(row, 1, ticket.ticketCode()); string(row, 2, ticket.holderName()); string(row, 3, ticket.buyerName());
                    string(row, 4, ticket.buyerEmail()); string(row, 5, ticket.buyerPhone()); string(row, 6, ticket.eventTitle());
                    date(row, 7, ticket.showingStartTime(), date); string(row, 8, ticket.ticketTypeName()); string(row, 9, ticket.orderCode());
                    if (ticket.unitPrice() != null) { Cell cell = row.createCell(10); cell.setCellValue(ticket.unitPrice().doubleValue()); cell.setCellStyle(currency); }
                    string(row, 11, status(ticket.status())); date(row, 12, ticket.checkedInAt(), date); date(row, 13, ticket.paidAt(), date);
                    afterId = ticket.id();
                }
            }
            finish(sheet, rowIndex - 1);
            Sheet info = book.createSheet("Thông tin báo cáo");
            metadata(info, 0, "Thời điểm xuất (Asia/Ho_Chi_Minh)", OffsetDateTime.now(bookingClock).toString());
            metadata(info, 1, "Số vé", Long.toString(number));
            metadata(info, 2, "Sự kiện", filter.eventId() == null ? "Tất cả" : filter.eventId().toString());
            metadata(info, 3, "Suất diễn", filter.showingId() == null ? "Tất cả" : filter.showingId().toString());
            metadata(info, 4, "Từ ngày thanh toán", filter.from() == null ? "Không giới hạn" : filter.from().toString());
            metadata(info, 5, "Đến ngày thanh toán", filter.to() == null ? "Không giới hạn" : filter.to().toString());
            metadata(info, 6, "Đơn vị dữ liệu", "Một dòng cho mỗi vé đã phát hành của đơn đã thanh toán; thời gian theo giờ Việt Nam.");
            info.setColumnWidth(0, 36 * 256); info.setColumnWidth(1, 80 * 256);
            book.write(output); output.flush();
        } finally { book.dispose(); }
    }

    private static SXSSFSheet sheet(SXSSFWorkbook book, int number, CellStyle header) {
        SXSSFSheet sheet = book.createSheet(number == 1 ? "Khách tham dự" : "Khách tham dự " + number);
        Row row = sheet.createRow(0); row.setHeightInPoints(26);
        for (int i = 0; i < HEADERS.length; i++) {
            Cell cell = row.createCell(i); cell.setCellValue(HEADERS[i]); cell.setCellStyle(header);
            sheet.setColumnWidth(i, (i == 0 ? 8 : i == 1 || i == 6 ? 42 : i == 4 ? 35 : 24) * 256);
        }
        sheet.createFreezePane(0, 1); return sheet;
    }
    private static void finish(SXSSFSheet sheet, int lastRow) { sheet.setAutoFilter(new CellRangeAddress(0, lastRow, 0, HEADERS.length - 1)); }
    private static void string(Row row, int column, String value) { if (value != null) row.createCell(column, CellType.STRING).setCellValue(value); }
    private static void date(Row row, int column, OffsetDateTime value, CellStyle style) {
        if (value != null) { Cell cell = row.createCell(column); cell.setCellValue(value.toLocalDateTime()); cell.setCellStyle(style); }
    }
    private static void metadata(Sheet sheet, int index, String key, String value) { Row row = sheet.createRow(index); string(row, 0, key); string(row, 1, value); }
    private static String status(String value) {
        return switch (value) { case "VALID" -> "Hợp lệ"; case "USED" -> "Đã check-in";
            case "EXPIRED" -> "Hết hạn"; case "CANCELLED" -> "Đã hủy"; default -> value; };
    }
}
