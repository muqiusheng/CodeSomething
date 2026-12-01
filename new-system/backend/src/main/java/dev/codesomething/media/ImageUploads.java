package dev.codesomething.media;

import dev.codesomething.api.ApiException;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.zip.CRC32;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import org.springframework.http.HttpStatus;
import org.springframework.web.multipart.MultipartFile;

final class ImageUploads {
    private static final int MB = 1024 * 1024;
    private static final int MAX_DIMENSION = 4096;
    private static final long MAX_WEBP_DECODE_PIXELS = 128L * 1024 * 1024;
    private static final long PNG_SIGNATURE = 0x89504e470d0a1a0aL;
    private static final int IHDR = 0x49484452, IDAT = 0x49444154, IEND = 0x49454e44;
    private static final int VP8 = 0x56503820, VP8L = 0x5650384c, VP8X = 0x56503858;
    private static final int ANIM = 0x414e494d, ANMF = 0x414e4d46;

    private enum Format {
        PNG("png", "image/png"), JPEG("jpeg", "image/jpeg"), WEBP("webp", "image/webp"), GIF("gif", "image/gif");

        final String reader;
        final String contentType;

        Format(String reader, String contentType) {
            this.reader = reader;
            this.contentType = contentType;
        }
    }

    private ImageUploads() {}

    static MediaService.Image prepare(MultipartFile file, boolean avatar) {
        if (file.isEmpty()) throw ApiException.invalid("file", "请选择需要上传的图片。");
        int limit = (avatar ? 2 : 5) * MB;
        if (file.getSize() > limit) throw tooLarge("上传的图片过大，请压缩后重试。");
        try {
            byte[] bytes = file.getBytes();
            if (bytes.length > limit) throw tooLarge("上传的图片过大，请压缩后重试。");
            Format format = format(bytes, avatar);
            if (avatar && format == Format.WEBP && bytes.length > MB) {
                throw tooLarge("WebP头像最大为1 MB，请压缩后重试或改用PNG、JPG。");
            }
            int frames = validateContainer(bytes, format, avatar);
            BufferedImage image = decode(bytes, format, frames);
            byte[] data = switch (format) {
                case PNG, JPEG -> resizeAndEncode(image, format, avatar);
                case WEBP, GIF -> bytes;
            };
            return new MediaService.Image(format.contentType, data);
        } catch (ApiException e) {
            throw e;
        } catch (IOException | RuntimeException e) {
            throw invalidImage();
        }
    }

    private static Format format(byte[] bytes, boolean avatar) {
        ByteBuffer header = ByteBuffer.wrap(bytes);
        if (bytes.length >= 8 && header.getLong(0) == PNG_SIGNATURE) return Format.PNG;
        if (bytes.length >= 3 && unsigned(bytes, 0) == 0xff && unsigned(bytes, 1) == 0xd8
            && unsigned(bytes, 2) == 0xff) return Format.JPEG;
        if (startsWith(bytes, 0, "RIFF") && startsWith(bytes, 8, "WEBP")) return Format.WEBP;
        if (!avatar && (startsWith(bytes, 0, "GIF87a") || startsWith(bytes, 0, "GIF89a"))) return Format.GIF;
        throw ApiException.invalid("file", avatar ? "头像仅支持PNG、JPG和WebP图片。" : "公告配图仅支持PNG、JPG、WebP和GIF图片。");
    }

    private static int validateContainer(byte[] bytes, Format format, boolean avatar) {
        switch (format) {
            case PNG -> validatePng(bytes);
            case JPEG -> {
                if (!hasJpegEndMarker(bytes, !avatar)) throw invalidImage();
            }
            case GIF -> {
                if (bytes.length < 14 || unsigned(bytes, bytes.length - 1) != 0x3b) throw invalidImage();
                requireDimensions(little16(bytes, 6), little16(bytes, 8));
            }
            case WEBP -> { return validateWebp(bytes); }
        }
        return 1;
    }

    private static boolean hasJpegEndMarker(byte[] bytes, boolean allowTrailer) {
        // The decoder still rejects damaged scans. Re-encoding drops any bytes after the image.
        int earliest = allowTrailer ? 2 : bytes.length - 2;
        for (int i = bytes.length - 2; i >= earliest; i--) {
            if (unsigned(bytes, i) == 0xff && unsigned(bytes, i + 1) == 0xd9) return true;
        }
        return false;
    }

    private static void validatePng(byte[] bytes) {
        ByteBuffer png = ByteBuffer.wrap(bytes);
        if (bytes.length < 33 || png.getInt(8) != 13 || png.getInt(12) != IHDR) throw invalidImage();
        requireDimensions(png.getInt(16), png.getInt(20));
        boolean hasData = false;
        CRC32 crc = new CRC32();
        for (int pos = 8; pos <= bytes.length - 12; ) {
            int size = png.getInt(pos);
            int type = png.getInt(pos + 4);
            if (size < 0 || size > bytes.length - pos - 12) throw invalidImage();
            crc.reset();
            crc.update(bytes, pos + 4, size + 4);
            if ((int) crc.getValue() != png.getInt(pos + 8 + size)) throw invalidImage();
            pos += size + 12;
            if (type == IDAT) hasData = true;
            if (type == IEND && size == 0 && hasData && pos == bytes.length) return;
        }
        throw invalidImage();
    }

    private static int validateWebp(byte[] bytes) {
        ByteBuffer webp = ByteBuffer.wrap(bytes);
        if (bytes.length < 20 || Integer.reverseBytes(webp.getInt(4)) != bytes.length - 8) throw invalidImage();
        int first = webp.getInt(12);
        int firstSize = chunkSize(webp, 12, bytes.length);
        if (first == VP8 || first == VP8L) {
            int[] dimensions = webpDimensions(webp, first, 20, firstSize);
            requireDimensions(dimensions[0], dimensions[1]);
            if (20 + firstSize + (firstSize & 1) != bytes.length) throw invalidImage();
            return 1;
        }
        if (first != VP8X || firstSize != 10 || (webp.getInt(20) & 0xc1ffffff) != 0) throw invalidImage();
        int canvasWidth = little24(bytes, 24) + 1;
        int canvasHeight = little24(bytes, 27) + 1;
        requireDimensions(canvasWidth, canvasHeight);
        boolean animated = (bytes[20] & 2) != 0;
        boolean hasAnimationHeader = false;
        int frames = 0;
        long pixels = 0;
        for (int pos = 30; pos < bytes.length; ) {
            int size = chunkSize(webp, pos, bytes.length);
            int type = webp.getInt(pos);
            int data = pos + 8;
            if (type == ANIM) {
                if (!animated || hasAnimationHeader || size != 6) throw invalidImage();
                hasAnimationHeader = true;
            } else if (type == ANMF) {
                if (!hasAnimationHeader || size < 16 || (bytes[data + 15] & 0xfc) != 0) throw invalidImage();
                int x = little24(bytes, data) * 2;
                int y = little24(bytes, data + 3) * 2;
                int width = little24(bytes, data + 6) + 1;
                int height = little24(bytes, data + 9) + 1;
                if (x + width > canvasWidth || y + height > canvasHeight) throw invalidImage();
                validateWebpFrame(webp, data + 16, data + size, width, height);
                pixels += (long) width * height;
                if (pixels > MAX_WEBP_DECODE_PIXELS) throw ApiException.invalid("file", "WebP动画解码尺寸过大，请缩小图片或减少帧数。");
                frames++;
            } else if (type == VP8 || type == VP8L) {
                if (animated || frames > 0) throw invalidImage();
                requireWebpDimensions(webp, type, data, size, canvasWidth, canvasHeight);
                frames++;
            }
            pos = data + size + (size & 1);
        }
        if (frames == 0) throw invalidImage();
        return frames;
    }

    private static void validateWebpFrame(ByteBuffer webp, int start, int end, int width, int height) {
        boolean decoded = false;
        for (int pos = start; pos < end; ) {
            int size = chunkSize(webp, pos, end);
            int type = webp.getInt(pos);
            int data = pos + 8;
            if (type == VP8 || type == VP8L) {
                if (decoded) throw invalidImage();
                requireWebpDimensions(webp, type, data, size, width, height);
                decoded = true;
            }
            pos = data + size + (size & 1);
        }
        if (!decoded) throw invalidImage();
    }

    private static int chunkSize(ByteBuffer webp, int pos, int end) {
        if (pos > end - 8) throw invalidImage();
        int size = Integer.reverseBytes(webp.getInt(pos + 4));
        if (size < 0 || (long) size + (size & 1) > end - pos - 8) throw invalidImage();
        if ((size & 1) != 0 && webp.get(pos + 8 + size) != 0) throw invalidImage();
        return size;
    }

    private static void requireWebpDimensions(ByteBuffer webp, int type, int pos, int size, int width, int height) {
        int[] dimensions = webpDimensions(webp, type, pos, size);
        if (dimensions[0] != width || dimensions[1] != height) throw invalidImage();
    }

    private static int[] webpDimensions(ByteBuffer webp, int type, int pos, int size) {
        byte[] bytes = webp.array();
        if (type == VP8L) {
            if (size < 5 || unsigned(bytes, pos) != 0x2f) throw invalidImage();
            int bits = Integer.reverseBytes(webp.getInt(pos + 1));
            if ((bits >>> 29) != 0) throw invalidImage();
            return new int[] {(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1};
        }
        if (size < 10 || (bytes[pos] & 1) != 0 || unsigned(bytes, pos + 3) != 0x9d
            || unsigned(bytes, pos + 4) != 1 || unsigned(bytes, pos + 5) != 0x2a) throw invalidImage();
        return new int[] {little16(bytes, pos + 6) & 0x3fff, little16(bytes, pos + 8) & 0x3fff};
    }

    private static BufferedImage decode(byte[] bytes, Format format, int frames) throws IOException {
        var readers = ImageIO.getImageReadersByFormatName(format.reader);
        if (!readers.hasNext()) throw new IllegalStateException("Missing image reader: " + format.reader);
        var reader = readers.next();
        try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            reader.setInput(stream, false, true);
            if (format != Format.WEBP) reader.addIIOReadWarningListener((source, warning) -> { throw invalidImage(); });
            requireDimensions(reader.getWidth(0), reader.getHeight(0));
            if (format == Format.GIF) {
                int gifFrames = reader.getNumImages(true);
                for (int i = 1; i < gifFrames; i++) requireDimensions(reader.getWidth(i), reader.getHeight(i));
            }
            BufferedImage image = reader.read(0);
            if (image == null) throw invalidImage();
            for (int i = 1; i < frames; i++) {
                requireDimensions(reader.getWidth(i), reader.getHeight(i));
                reader.read(i).flush();
            }
            return image;
        } finally {
            reader.dispose();
        }
    }

    private static byte[] resizeAndEncode(BufferedImage image, Format format, boolean avatar) throws IOException {
        int width = image.getWidth(), height = image.getHeight();
        int cropWidth = avatar ? Math.min(width, height) : width;
        int cropHeight = avatar ? cropWidth : height;
        int targetWidth = Math.min(avatar ? 256 : 1920, cropWidth);
        int targetHeight = Math.max(1, (int) Math.round(cropHeight * (double) targetWidth / cropWidth));
        int x = (width - cropWidth) / 2;
        int y = (height - cropHeight) / 2;
        int type = format == Format.PNG && image.getColorModel().hasAlpha() ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB;
        var output = new BufferedImage(targetWidth, targetHeight, type);
        var graphics = output.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.drawImage(image, 0, 0, targetWidth, targetHeight, x, y, x + cropWidth, y + cropHeight, null);
        } finally {
            graphics.dispose();
        }
        var bytes = new ByteArrayOutputStream();
        try (var stream = new MemoryCacheImageOutputStream(bytes)) {
            if (!ImageIO.write(output, format.reader, stream)) throw new IllegalStateException("Missing image writer: " + format.reader);
        }
        return bytes.toByteArray();
    }

    private static void requireDimensions(int width, int height) {
        if (width <= 0 || height <= 0 || width > MAX_DIMENSION || height > MAX_DIMENSION) {
            throw ApiException.invalid("file", "图片宽高必须在1至4096像素之间。");
        }
    }

    private static boolean startsWith(byte[] bytes, int offset, String value) {
        return bytes.length >= offset + value.length()
            && new String(bytes, offset, value.length(), StandardCharsets.US_ASCII).equals(value);
    }

    private static int unsigned(byte[] bytes, int offset) {
        return Byte.toUnsignedInt(bytes[offset]);
    }

    private static int little16(byte[] bytes, int offset) {
        return unsigned(bytes, offset) | unsigned(bytes, offset + 1) << 8;
    }

    private static int little24(byte[] bytes, int offset) {
        return little16(bytes, offset) | unsigned(bytes, offset + 2) << 16;
    }

    private static ApiException invalidImage() {
        return ApiException.invalid("file", "图片内容无效或已损坏，请重新选择图片。");
    }

    private static ApiException tooLarge(String message) {
        return new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE", message, Map.of("field", "file"));
    }
}
