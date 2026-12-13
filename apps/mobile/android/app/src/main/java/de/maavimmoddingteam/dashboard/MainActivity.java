package de.maavimmoddingteam.dashboard;

import android.app.DownloadManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        enableDownloads();
    }

    /**
     * Dateien aus dem Dashboard (Anhänge, Ticket-Transkripte, App-Pakete) über den Android-Download-Manager
     * speichern. Das Session-Cookie wird nur an die eigene Domain mitgegeben, damit geschützte Dateien
     * funktionieren; fremde Hosts bekommen kein Cookie.
     */
    private void enableDownloads() {
        WebView webView = getBridge().getWebView();
        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            try {
                Uri uri = Uri.parse(url);
                if (!"https".equals(uri.getScheme()) && !"http".equals(uri.getScheme())) return;
                String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
                DownloadManager.Request req = new DownloadManager.Request(uri);
                Uri appUri = Uri.parse(getBridge().getServerUrl());
                if (appUri.getHost() != null && appUri.getHost().equals(uri.getHost())) {
                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null) req.addRequestHeader("Cookie", cookies);
                }
                req.addRequestHeader("User-Agent", userAgent);
                req.setMimeType(mimeType);
                req.setTitle(fileName);
                req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                dm.enqueue(req);
                Toast.makeText(this, "Download gestartet: " + fileName, Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Download fehlgeschlagen", Toast.LENGTH_SHORT).show();
            }
        });
    }
}
