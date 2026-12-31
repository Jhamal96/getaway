package org.ajdapp.getawaycrew;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.graphics.Color;

public class MainActivity extends Activity {
 private static final int PICK_FILES=1;
 private WebView browser;
 private ValueCallback<Uri[]> pendingFiles;
 private static final String HOME="https://the-getaway-crew.floot.app/";
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  browser=new WebView(this);
  browser.setLayoutParams(new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT));
  browser.setBackgroundColor(Color.rgb(247,245,239));
  WebSettings settings=browser.getSettings();
  settings.setJavaScriptEnabled(true);
  settings.setDomStorageEnabled(true);
  settings.setAllowFileAccess(false);
  settings.setAllowContentAccess(false);
  settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  browser.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params) {
    if(pendingFiles!=null)pendingFiles.onReceiveValue(null);
    pendingFiles=callback;
    Intent pick=params.createIntent();
    if(params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE)pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
    String[] types=params.getAcceptTypes();
    if(types!=null&&types.length>1){pick.setType("*/*");pick.putExtra(Intent.EXTRA_MIME_TYPES,types);}
    try { startActivityForResult(pick,PICK_FILES); }
    catch(Exception e){pendingFiles=null;callback.onReceiveValue(null);}
    return true;
   }
  });
  browser.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req) {
    if(!req.isForMainFrame())return false;
    Uri uri=req.getUrl();
    if("https".equals(uri.getScheme())&&("the-getaway-crew.floot.app".equals(uri.getHost())||"getaway.ajdapp.org".equals(uri.getHost())))return false;
    try { startActivity(new Intent(Intent.ACTION_VIEW,uri)); }catch(Exception ignored){}
    return true;
   }
  });
  FrameLayout root=new FrameLayout(this);
  root.setBackgroundColor(Color.rgb(247,245,239));
  root.addView(browser);
  root.setOnApplyWindowInsetsListener((view,insets)->{
   view.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
   return insets.consumeSystemWindowInsets();
  });
  setContentView(root);
  browser.loadUrl(HOME);
 }
 @Override protected void onActivityResult(int request,int result,Intent data) {
  if(request!=PICK_FILES){super.onActivityResult(request,result,data);return;}
  if(pendingFiles==null)return;
  Uri[] picked=null;
  if(result==RESULT_OK&&data!=null){
   if(data.getClipData()!=null){
    picked=new Uri[data.getClipData().getItemCount()];
    for(int i=0;i<picked.length;i++)picked[i]=data.getClipData().getItemAt(i).getUri();
   }else if(data.getData()!=null)picked=new Uri[]{data.getData()};
  }
  pendingFiles.onReceiveValue(picked);
  pendingFiles=null;
 }
 @Override public void onBackPressed() {
  if(browser!=null&&browser.canGoBack())browser.goBack();
  else super.onBackPressed();
 }
 @Override protected void onDestroy() {
  if(browser!=null){browser.destroy();browser=null;}
  super.onDestroy();
 }
}
