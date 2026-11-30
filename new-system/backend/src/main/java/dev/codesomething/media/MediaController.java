package dev.codesomething.media;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.ServletWebRequest;

@RestController
public class MediaController {
    private final MediaService media;

    public MediaController(MediaService media) {
        this.media = media;
    }

    @RequestMapping(path = "/api/v1/media/{id}", method = {RequestMethod.GET, RequestMethod.HEAD})
    void media(@PathVariable String id, HttpServletRequest request, HttpServletResponse response) throws IOException {
        var asset = media.metadata(id);
        String etag = '"' + asset.sha256() + '"';
        boolean conditional = new ServletWebRequest(request, response).checkNotModified(etag);
        boolean head = "HEAD".equals(request.getMethod());
        byte[] body = conditional || head ? null : media.data(id, asset.sha256());
        response.setHeader(HttpHeaders.CACHE_CONTROL, "public, max-age=31536000, immutable");
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
        response.setContentType(asset.contentType());
        response.setHeader(HttpHeaders.ETAG, etag);
        if (!conditional) response.setContentLength(asset.size());
        if (body != null) response.getOutputStream().write(body);
    }
}
