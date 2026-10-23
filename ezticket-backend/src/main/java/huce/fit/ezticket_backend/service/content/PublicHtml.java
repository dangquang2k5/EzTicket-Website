package huce.fit.ezticket_backend.service.content;

import org.jsoup.Jsoup;
import org.jsoup.safety.Safelist;

/** HTML descriptions may contain formatting/images, but never scripts or event handlers. */
public final class PublicHtml {
    private PublicHtml() { }
    public static String clean(String html) {
        return html == null ? "" : Jsoup.clean(html, Safelist.relaxed()
                .addEnforcedAttribute("a", "rel", "nofollow noopener noreferrer"));
    }
    public static String text(String html) {
        return html == null ? "" : Jsoup.parse(html).text();
    }
}
