package ni.leones.taller;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.FileProvider;

import java.io.File;
import java.io.OutputStream;

public class MainActivity extends AppCompatActivity {

  private static final String INICIO = "https://jjfs892009-byte.github.io/docs-html-web/taller/";
  private WebView web;
  private ValueCallback<Uri[]> subida;
  private Uri fotoCamara;

  private final androidx.activity.result.ActivityResultLauncher<Intent> elegir =
      registerForActivityResult(new androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult(), res -> {
        if (subida == null) return;
        Uri[] r = null;
        if (res.getResultCode() == Activity.RESULT_OK) {
          Intent d = res.getData();
          if (d != null && d.getData() != null) r = new Uri[]{ d.getData() };
          else if (fotoCamara != null) r = new Uri[]{ fotoCamara };
        }
        subida.onReceiveValue(r);
        subida = null;
      });

  @Override
  protected void onCreate(Bundle b) {
    super.onCreate(b);
    if (Build.VERSION.SDK_INT >= 23 &&
        checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
      ActivityCompat.requestPermissions(this, new String[]{ Manifest.permission.CAMERA }, 1);
    }

    web = new WebView(this);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setLoadWithOverviewMode(true);
    s.setUseWideViewPort(true);
    s.setCacheMode(WebSettings.LOAD_NO_CACHE);
    web.clearCache(true);

    web.addJavascriptInterface(new Puente(), "TallerNativo");

    web.setWebViewClient(new WebViewClient() {
      @Override
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
        return abrirFuera(req.getUrl());
      }
    });

    web.setWebChromeClient(new WebChromeClient() {
      @Override
      public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
        if (subida != null) subida.onReceiveValue(null);
        subida = cb;
        try {
          Intent contenido = params.createIntent();
          Intent camara = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
          Intent chooser;
          if (camara.resolveActivity(getPackageManager()) != null &&
              checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            File dir = new File(getCacheDir(), "camara");
            dir.mkdirs();
            File f = new File(dir, "foto-" + System.currentTimeMillis() + ".jpg");
            fotoCamara = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".fileprovider", f);
            camara.putExtra(MediaStore.EXTRA_OUTPUT, fotoCamara);
            chooser = Intent.createChooser(contenido, "Elegir o tomar foto");
            chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{ camara });
          } else {
            fotoCamara = null;
            chooser = Intent.createChooser(contenido, "Elegir archivo");
          }
          elegir.launch(chooser);
          return true;
        } catch (Exception e) {
          subida = null;
          return false;
        }
      }
    });

    web.setDownloadListener(new DownloadListener() {
      @Override
      public void onDownloadStart(String url, String ua, String cd, String mime, long len) {
        if (url.startsWith("blob:")) {
          web.evaluateJavascript(lectorBlob(url), null);
        } else if (url.startsWith("data:")) {
          guardarDataUrl(url, "contactos-" + System.currentTimeMillis());
        } else {
          abrirFuera(Uri.parse(url));
        }
      }
    });

    getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
      @Override public void handleOnBackPressed() {
        if (web.canGoBack()) web.goBack(); else finish();
      }
    });

    if (b != null) web.restoreState(b); else web.loadUrl(INICIO);
  }

  @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

  // Abre WhatsApp, teléfono, correo y demás fuera del WebView. Devuelve true si lo manejó.
  private boolean abrirFuera(Uri u) {
    String host = u.getHost() == null ? "" : u.getHost();
    String sch = u.getScheme() == null ? "" : u.getScheme();
    boolean externo = sch.equals("tel") || sch.equals("mailto") || sch.equals("whatsapp") || sch.equals("sms")
        || sch.equals("intent") || host.equals("wa.me") || host.equals("api.whatsapp.com") || host.endsWith("whatsapp.com");
    if (!externo) return false;
    try { startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
    catch (ActivityNotFoundException e) { toast("No se encontró una app para abrir eso."); }
    return true;
  }

  // Lee un blob (el .vcf de contactos) y lo pasa al puente nativo para guardarlo.
  private String lectorBlob(String url) {
    return "(function(){var x=new XMLHttpRequest();x.open('GET','" + url + "',true);x.responseType='blob';" +
        "x.onload=function(){var r=new FileReader();r.onloadend=function(){TallerNativo.guardar(r.result,'Clientes-Taller.vcf');};r.readAsDataURL(x.response);};x.send();})();";
  }

  private void guardarDataUrl(String dataUrl, String nombre) {
    try {
      int coma = dataUrl.indexOf(',');
      byte[] datos = Base64.decode(dataUrl.substring(coma + 1), Base64.DEFAULT);
      String nom = nombre.endsWith(".vcf") ? nombre : nombre + ".vcf";
      if (Build.VERSION.SDK_INT >= 29) {
        ContentValues cv = new ContentValues();
        cv.put(MediaStore.Downloads.DISPLAY_NAME, nom);
        cv.put(MediaStore.Downloads.MIME_TYPE, "text/vcard");
        Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
        if (uri != null) { OutputStream o = getContentResolver().openOutputStream(uri); o.write(datos); o.close(); }
      } else {
        File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        dir.mkdirs();
        File f = new File(dir, nom);
        java.io.FileOutputStream o = new java.io.FileOutputStream(f); o.write(datos); o.close();
      }
      toast("Contactos guardados en Descargas");
    } catch (Exception e) { toast("No se pudo guardar el archivo."); }
  }

  private void toast(String t) { runOnUiThread(() -> Toast.makeText(this, t, Toast.LENGTH_SHORT).show()); }

  private class Puente {
    @JavascriptInterface public void guardar(String dataUrl, String nombre) { guardarDataUrl(dataUrl, nombre); }
  }
}
