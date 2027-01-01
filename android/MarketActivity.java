package games.lastguest.monsoon;

import android.app.Activity;
import android.os.Bundle;
import android.os.Build;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.IOException;
import java.io.ByteArrayInputStream;

/** One offline document. No native JS bridge, remote navigation or storage permissions. */
public final class MarketActivity extends Activity {
    private static final String PAGE = "https://appassets.androidplatform.net/lantern.html";
    private WebView game;
    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
        } else {
            legacyImmersive();
        }
    }
    @SuppressWarnings("deprecation")
    private void legacyImmersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WindowManager.LayoutParams display = getWindow().getAttributes();
        display.preferredRefreshRate = 60f;
        getWindow().setAttributes(display);
        game = new WebView(this);
        game.setBackgroundColor(0xff0a1422);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setSupportZoom(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !PAGE.equals(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                String url = req.getUrl().toString();
                if (PAGE.equals(url)) {
                    try {
                        return new WebResourceResponse("text/html", "UTF-8", getAssets().open("index.html"));
                    } catch (IOException missing) {
                        return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream("Missing game data".getBytes()));
                    }
                }
                if (url.startsWith("data:") || url.startsWith("blob:")) return null;
                return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
        });
        setContentView(game);
        immersive();
        game.loadUrl(PAGE);
    }
    @Override public void onWindowFocusChanged(boolean active) {
        super.onWindowFocusChanged(active);
        if (active) immersive();
    }
    @Override public void onPause() {
        game.evaluateJavascript("if(document.body.classList.contains('playing')&&!document.querySelector('dialog').open) document.getElementById('pause').click()",null);
        game.onPause();
        super.onPause();
    }
    @Override public void onResume() {
        super.onResume();
        if (game != null) game.onResume();
    }
    @Override public void onDestroy() {
        if (game != null) game.destroy();
        super.onDestroy();
    }
}
