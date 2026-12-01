package dev.codesomething.media;

import dev.codesomething.api.ApiException;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;
import java.util.Base64;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import static org.junit.jupiter.api.Assertions.*;

class ImageUploadsTest {
    // Each sample was encoded with Pillow from one or two solid-color images.
    private static final String LOSSY_WEBP = "UklGRjoAAABXRUJQVlA4IC4AAADwAQCdASoDAAIAAUAmJaACdLoB+AAF9AAA2m/9pZ+lY+lY/ik/+Uq8Fjc3wAAA";
    private static final String LOSSLESS_WEBP = "UklGRh4AAABXRUJQVlA4TBEAAAAvA4AAEAfQw0L1v6yBiOh/AAA=";
    private static final String EXTENDED_WEBP = "UklGRl4AAABXRUJQVlA4WAoAAAAQAAAAAwAAAgAAQUxQSAoAAAABB1DWiAhERP8DVlA4IC4AAADwAQCdASoEAAMAAUAmJaACdLoB+AAF9AAA2m/9pZ+lY+lY/ik/+Uq8Fjc3wAAA";
    private static final String ANIMATED_WEBP = "UklGRtQAAABXRUJQVlA4WAoAAAASAAAAAwAAAgAAQU5JTQYAAAAAAAAAAABBTk1GWAAAAAAAAAAAAAMAAAIAADIAAAJBTFBICgAAAAEHUNaICERE/wNWUDggLgAAADABAJ0BKgQAAwABQCYloAADcAD9xx//9pZ//2Vj//SsfxSf//lK/+N3+7LeAABBTk1GSAAAAAAAAAAAAAMAAAIAADIAAABWUDggMAAAADQBAJ0BKgQAAwAAACYloAADcAD+1Jl//52D/70f+mPZL//+BO//4E7//gTv/AAAAA==";

    @Test void preservesSupportedWebpContainers() {
        for (var sample : new String[] {LOSSY_WEBP, LOSSLESS_WEBP, EXTENDED_WEBP, ANIMATED_WEBP}) {
            byte[] bytes = Base64.getDecoder().decode(sample);
            for (boolean avatar : new boolean[] {true, false}) {
                var image = ImageUploads.prepare(file(bytes), avatar);
                assertEquals("image/webp", image.contentType());
                assertArrayEquals(bytes, image.data());
            }
        }
    }

    @Test void rejectsTruncatedWebpEvenWhenContainerLengthsAreRepaired() {
        byte[] sample = Base64.getDecoder().decode(LOSSY_WEBP);
        byte[] bytes = Arrays.copyOf(sample, 30);
        var header = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        header.putInt(4, bytes.length - 8);
        header.putInt(16, bytes.length - 20);
        assertEquals("INVALID_REQUEST", assertThrows(ApiException.class, () -> ImageUploads.prepare(file(bytes), true)).code);
    }

    @Test void rejectsWebpCanvasLargerThan4096AndEnforcesAvatarSize() {
        byte[] animated = Base64.getDecoder().decode(ANIMATED_WEBP);
        animated[25] = 16;
        assertEquals("INVALID_REQUEST", assertThrows(ApiException.class, () -> ImageUploads.prepare(file(animated), false)).code);

        byte[] oversized = Arrays.copyOf(Base64.getDecoder().decode(LOSSLESS_WEBP), 1024 * 1024 + 1);
        assertEquals("FILE_TOO_LARGE", assertThrows(ApiException.class, () -> ImageUploads.prepare(file(oversized), true)).code);
    }

    @Test void scalesAnnouncementPngAndPreservesGifBytes() throws Exception {
        var png = ImageUploads.prepare(file(image("png", 2048, 32)), false);
        var scaled = ImageIO.read(new ByteArrayInputStream(png.data()));
        assertEquals(1920, scaled.getWidth());
        assertEquals(30, scaled.getHeight());

        byte[] gif = image("gif", 2, 2);
        var announcement = ImageUploads.prepare(file(gif), false);
        assertEquals("image/gif", announcement.contentType());
        assertArrayEquals(gif, announcement.data());
        assertEquals("INVALID_REQUEST", assertThrows(ApiException.class, () -> ImageUploads.prepare(file(gif), true)).code);
    }

    @Test void rejectsTruncatedAnnouncementJpegWithOrWithoutAnEndMarker() throws Exception {
        byte[] jpeg = image("jpeg", 128, 128);
        byte[] withoutEnd = Arrays.copyOf(jpeg, jpeg.length - 2);
        assertEquals("INVALID_REQUEST", assertThrows(ApiException.class,
            () -> ImageUploads.prepare(file(withoutEnd), false)).code);

        byte[] missingPixels = Arrays.copyOf(jpeg, jpeg.length - 96);
        missingPixels[missingPixels.length - 2] = (byte) 0xff;
        missingPixels[missingPixels.length - 1] = (byte) 0xd9;
        assertEquals("INVALID_REQUEST", assertThrows(ApiException.class,
            () -> ImageUploads.prepare(file(missingPixels), false)).code);
    }

    @Test void avatarJpegStillRequiresTheEndMarkerAtTheEndOfTheFile() throws Exception {
        byte[] jpeg = image("jpeg", 16, 16);
        byte[] withTrailer = Arrays.copyOf(jpeg, jpeg.length + 1);
        assertEquals("INVALID_REQUEST", assertThrows(ApiException.class,
            () -> ImageUploads.prepare(file(withTrailer), true)).code);
    }

    private static byte[] image(String format, int width, int height) throws Exception {
        var output = new ByteArrayOutputStream();
        assertTrue(ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB), format, output));
        return output.toByteArray();
    }

    private static MockMultipartFile file(byte[] bytes) {
        return new MockMultipartFile("file", "image.png", "image/png", bytes);
    }
}
