package org.ajdapp.getaway;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Shows the Getaway site full screen. The site's own service worker keeps a copy on the phone and
 * brings in new versions, so a release of the site is also the over-the-air update for this app.
 */
public class MainActivity extends Activity {
    private static final Uri HOME = Uri.parse(BuildConfig.HOME);
    private static final int PICK_FILE = 1;

    private FrameLayout root;
    private WebView web;
    private View offline;
    private boolean failed;
    private ValueCallback<Uri[]> picking;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        setContentView(root);
        edgeToEdge();
        addWeb();
        if (state == null || web.restoreState(state) == null) web.loadUrl(BuildConfig.HOME);
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
    }

    private void addWeb() {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.page));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportMultipleWindows(true);
        web.addJavascriptInterface(new Bridge(), "GetawayApp");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Dialogs());
        root.addView(web, 0, new FrameLayout.LayoutParams(-1, -1));
    }

    /** Pages of the site stay here. Downloads and every other address open in the person's browser. */
    private boolean isOurs(Uri u) {
        String path = u.getPath() == null ? "" : u.getPath();
        return HOME.getScheme().equals(u.getScheme()) && HOME.getAuthority().equals(u.getAuthority())
                && !path.endsWith(".apk") && !path.contains("/download");
    }

    private void openOutside(Uri u) {
        String scheme = u.getScheme();
        if (scheme == null || !scheme.matches("https?|mailto|tel|sms")) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ignored) {
        }
    }

    private class Pages extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (isOurs(r.getUrl())) return false;
            openOutside(r.getUrl());
            return true;
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (!r.isForMainFrame()) return;
            failed = true;
            showOffline(true);
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            if (!failed) showOffline(false);
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            // Android may stop the page to free memory. Start it again instead of closing the app.
            root.removeView(web);
            web.destroy();
            addWeb();
            web.loadUrl(BuildConfig.HOME);
            return true;
        }
    }

    private class Dialogs extends WebChromeClient {
        @Override
        public boolean onCreateWindow(WebView v, boolean dialog, boolean gesture, Message result) {
            // Links that ask for a new tab: catch the address and hand it to the browser.
            WebView catcher = new WebView(MainActivity.this);
            catcher.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
                    openOutside(r.getUrl());
                    w.post(w::destroy);
                    return true;
                }
            });
            ((WebView.WebViewTransport) result.obj).setWebView(catcher);
            result.sendToTarget();
            return true;
        }

        @Override
        public boolean onJsAlert(WebView v, String url, String message, JsResult r) {
            ask(message, r).show();
            return true;
        }

        @Override
        public boolean onJsConfirm(WebView v, String url, String message, JsResult r) {
            ask(message, r).setNegativeButton(R.string.cancel, (d, w) -> r.cancel()).show();
            return true;
        }

        private AlertDialog.Builder ask(String message, JsResult r) {
            return new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton(R.string.ok, (d, w) -> r.confirm()).setOnCancelListener(d -> r.cancel());
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
            if (picking != null) picking.onReceiveValue(null);
            picking = done;
            try {
                startActivityForResult(p.createIntent(), PICK_FILE);
            } catch (ActivityNotFoundException e) {
                picking = null;
                return false;
            }
            return true;
        }
    }

    /** What the page may ask the phone for. Keep it this small: the page is updated from the web. */
    private class Bridge {
        @JavascriptInterface
        public int version() {
            return BuildConfig.VERSION_CODE;
        }

        @JavascriptInterface
        public void tick() {
            runOnUiThread(() -> root.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK));
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request != PICK_FILE || picking == null) return;
        picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        picking = null;
    }

    private void showOffline(boolean on) {
        if (offline == null && on) {
            LinearLayout box = new LinearLayout(this);
            box.setOrientation(LinearLayout.VERTICAL);
            box.setGravity(Gravity.CENTER);
            box.setClickable(true);
            box.setBackgroundColor(getColor(R.color.page));
            int pad = Math.round(24 * getResources().getDisplayMetrics().density);
            box.setPadding(pad, pad, pad, pad);
            box.addView(text(R.string.offline_title, 24, R.color.ink));
            box.addView(text(R.string.offline_body, 16, R.color.soft));
            Button again = new Button(this);
            again.setText(R.string.retry);
            again.setAllCaps(false);
            again.setOnClickListener(v -> {
                failed = false;
                web.loadUrl(BuildConfig.HOME);
            });
            LinearLayout.LayoutParams at = new LinearLayout.LayoutParams(-2, -2);
            at.topMargin = pad;
            box.addView(again, at);
            offline = box;
            root.addView(box, new FrameLayout.LayoutParams(-1, -1));
        }
        if (offline != null) offline.setVisibility(on ? View.VISIBLE : View.GONE);
    }

    private TextView text(int string, int size, int color) {
        TextView t = new TextView(this);
        t.setText(string);
        t.setTextSize(size);
        t.setTextColor(getColor(color));
        t.setGravity(Gravity.CENTER);
        return t;
    }

    /** From version 136 the web view reports the system bars to the page; older ones need the space left here. */
    private boolean pageKnowsInsets() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        try {
            return p != null && Integer.parseInt(p.versionName.split("\\.")[0]) >= 136;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    private void edgeToEdge() {
        if (Build.VERSION.SDK_INT < 30) return; // the system keeps the page clear of its bars
        getWindow().setDecorFitsSystemWindows(false);
        boolean known = pageKnowsInsets();
        root.setOnApplyWindowInsetsListener((v, in) -> {
            Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            Insets keys = in.getInsets(WindowInsets.Type.ime());
            boolean typing = keys.bottom > 0;
            if (!known) {
                v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, keys.bottom));
                return WindowInsets.CONSUMED;
            }
            v.setPadding(0, 0, 0, keys.bottom);
            WindowInsets.Builder rest = new WindowInsets.Builder(in).setInsets(WindowInsets.Type.ime(), Insets.NONE);
            if (typing) {
                Insets nav = in.getInsets(WindowInsets.Type.navigationBars());
                rest.setInsets(WindowInsets.Type.navigationBars(), Insets.of(nav.left, nav.top, nav.right, 0));
            }
            return rest.build();
        });
        barIcons();
    }

    private void barIcons() {
        if (Build.VERSION.SDK_INT < 30) return;
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        int both = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        getWindow().getDecorView().post(() -> {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) c.setSystemBarsAppearance(night ? 0 : both, both);
        });
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        barIcons();
        web.setBackgroundColor(getColor(R.color.page));
    }

    /** Back closes what is open in the page first, then goes to the first tab, then leaves the app. */
    private void back() {
        web.evaluateJavascript("!!(window.getawayBack&&window.getawayBack())", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override
    @SuppressLint("GestureBackNavigation") // only Android 12 and older come here
    public void onBackPressed() {
        back();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        root.removeAllViews();
        web.destroy();
        super.onDestroy();
    }
}
