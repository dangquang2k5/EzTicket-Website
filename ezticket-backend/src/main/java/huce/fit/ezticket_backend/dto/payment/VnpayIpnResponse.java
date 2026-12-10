package huce.fit.ezticket_backend.dto.payment;

import com.fasterxml.jackson.annotation.JsonProperty;

/** The provider requires these exact property names and HTTP 200, including on rejection. */
public record VnpayIpnResponse(@JsonProperty("RspCode") String responseCode,
                               @JsonProperty("Message") String message) {
    public static VnpayIpnResponse accepted() { return new VnpayIpnResponse("00", "Confirm Success"); }
    public static VnpayIpnResponse duplicate() { return new VnpayIpnResponse("02", "Order already confirmed"); }
    public static VnpayIpnResponse notFound() { return new VnpayIpnResponse("01", "Order not found"); }
    public static VnpayIpnResponse wrongAmount() { return new VnpayIpnResponse("04", "Invalid amount"); }
    public static VnpayIpnResponse invalidSignature() { return new VnpayIpnResponse("97", "Invalid signature or merchant"); }
    public static VnpayIpnResponse retry() { return new VnpayIpnResponse("99", "Unable to process notification"); }
}
