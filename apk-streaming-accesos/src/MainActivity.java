package ni.leones.streaming.enlaces;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.*;

public class MainActivity extends Activity {
  private static final String PORTAL="https://streaming-nicaragua-accesos.jjfs892009.chatgpt.site/";
  int dp(int n){return (int)(getResources().getDisplayMetrics().density*n+0.5f);}
  TextView text(String s,int size,int color,boolean bold){
    TextView v=new TextView(this); v.setText(s);v.setTextSize(size);v.setTextColor(color);v.setGravity(Gravity.CENTER);
    if(bold)v.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return v;
  }
  @Override public void onCreate(Bundle b){
    super.onCreate(b);getWindow().setStatusBarColor(Color.rgb(17,18,24));getWindow().setNavigationBarColor(Color.rgb(17,18,24));
    LinearLayout layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);layout.setBackgroundColor(Color.rgb(17,18,24));layout.setPadding(dp(24),dp(32),dp(24),dp(32));layout.setGravity(Gravity.CENTER);
    TextView mark=text("S",48,Color.WHITE,true);
    GradientDrawable icon=new GradientDrawable();icon.setColor(Color.rgb(211,64,78));icon.setCornerRadius(dp(20));mark.setBackground(icon);
    layout.addView(mark,new LinearLayout.LayoutParams(dp(88),dp(88)));
    TextView brand=text("Streaming Nicaragua",18,0xffff949c,true);
    LinearLayout.LayoutParams top=new LinearLayout.LayoutParams(-1,-2);top.topMargin=dp(22);layout.addView(brand,top);
    TextView title=text("Generador de enlaces",30,Color.WHITE,true);layout.addView(title,new LinearLayout.LayoutParams(-1,-2));
    TextView description=text("Administrá tus cuentas y compartí páginas con vigencia de 30 días.",16,0xffbcbfcd,false);
    LinearLayout.LayoutParams desc=new LinearLayout.LayoutParams(-1,-2);desc.topMargin=dp(14);layout.addView(description,desc);
    Button open=new Button(this);open.setText("Abrir mi panel");open.setTextSize(17);open.setAllCaps(false);open.setTextColor(Color.WHITE);GradientDrawable btn=new GradientDrawable();btn.setColor(Color.rgb(211,64,78));btn.setCornerRadius(dp(12));open.setBackground(btn);
    LinearLayout.LayoutParams button=new LinearLayout.LayoutParams(-1,dp(54));button.topMargin=dp(35);layout.addView(open,button);
    open.setOnClickListener(v->openPortal());
    TextView note=text("El panel se abre en tu navegador para iniciar sesión de forma segura.",13,0xffbcbfcd,false);
    LinearLayout.LayoutParams small=new LinearLayout.LayoutParams(-1,-2);small.topMargin=dp(16);layout.addView(note,small);
    setContentView(layout);
    if(b==null) openPortal();
  }
  void openPortal(){
    try{
      Intent i=new Intent(Intent.ACTION_VIEW,Uri.parse(PORTAL));i.addCategory(Intent.CATEGORY_BROWSABLE);
      startActivity(i);
    }catch(Exception e){Toast.makeText(this,"No hay un navegador disponible.",Toast.LENGTH_LONG).show();}
  }
}