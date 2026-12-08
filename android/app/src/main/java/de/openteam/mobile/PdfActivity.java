package de.openteam.mobile;

import android.content.*;
import android.graphics.*;
import android.graphics.pdf.PdfRenderer;
import android.os.*;
import android.view.*;
import android.widget.*;
import androidx.appcompat.app.AppCompatActivity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import androidx.core.view.*;
import java.io.*;
import java.util.concurrent.*;

/** Local, paged PDF viewer. Only one rendered page is kept in memory. */
public final class PdfActivity extends AppCompatActivity {
    private String tr(String source){return AppLanguage.text(this,source);}

    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private PdfRenderer renderer;
    private ZoomPage image;
    private TextView label;
    private Button previous,next;
    private int page,version;
    private volatile boolean closed;
    private File file;
    private final ActivityResultLauncher<String> saveDocument=registerForActivityResult(new ActivityResultContracts.CreateDocument("application/pdf"),uri->{
        if(uri==null||file==null||closed)return;
        worker.execute(()->{try(InputStream in=new FileInputStream(file);OutputStream out=getContentResolver().openOutputStream(uri)){
            if(out==null)throw new IOException(tr("Datei konnte nicht geöffnet werden"));
            byte[] buffer=new byte[16384];int n;while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
            runOnUiThread(()->Toast.makeText(this,R.string.pdf_saved,Toast.LENGTH_SHORT).show());
        }catch(Exception e){runOnUiThread(()->Toast.makeText(this,R.string.pdf_save_error,Toast.LENGTH_LONG).show());}});
    });
    @Override protected void attachBaseContext(Context base){super.attachBaseContext(AppLanguage.wrap(base));}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(Color.rgb(12,19,29));
        ViewCompat.setOnApplyWindowInsetsListener(root,(v,insets)->{var bars=insets.getInsets(WindowInsetsCompat.Type.systemBars());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;});
        LinearLayout toolbar=new LinearLayout(this);toolbar.setGravity(Gravity.CENTER_VERTICAL);toolbar.setPadding(dp(12),dp(8),dp(12),dp(8));
        Button back=button(tr("Zurück"),()->finish());toolbar.addView(back);
        TextView title=new TextView(this);title.setTextColor(Color.rgb(237,243,249));title.setTextSize(15);title.setMaxLines(1);title.setEllipsize(android.text.TextUtils.TruncateAt.END);title.setPadding(dp(12),0,dp(12),0);title.setText(getIntent().getStringExtra("name"));toolbar.addView(title,new LinearLayout.LayoutParams(0,ViewGroup.LayoutParams.WRAP_CONTENT,1));
        Button menu=button(tr("Mehr"),()->{});menu.setContentDescription(tr("PDF speichern oder teilen"));
        menu.setOnClickListener(v->{PopupMenu actions=new PopupMenu(this,menu);actions.getMenu().add(tr("Speichern"));actions.getMenu().add(tr("Teilen"));actions.setOnMenuItemClickListener(item->{
            if(file==null)return true;
            if(tr("Speichern").contentEquals(item.getTitle()))saveDocument.launch(OpenTeamMobilePlugin.cleanName(getIntent().getStringExtra("name")));
            else {var uri=FileProvider.getUriForFile(this,getPackageName()+".fileprovider",file);startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION),tr("PDF teilen")));}
            return true;
        });actions.show();});toolbar.addView(menu);root.addView(toolbar);
        image=new ZoomPage(this);image.setContentDescription(tr("PDF-Seite. Mit zwei Fingern vergrößern, mit einem Finger verschieben."));root.addView(image,new LinearLayout.LayoutParams(-1,0,1));
        LinearLayout controls=new LinearLayout(this);controls.setGravity(Gravity.CENTER);controls.setPadding(dp(12),dp(8),dp(12),dp(8));
        previous=button(tr("Vorherige"),()->render(page-1));next=button(tr("Nächste"),()->render(page+1));label=new TextView(this);label.setTextColor(Color.WHITE);label.setPadding(16,0,16,0);label.setText(R.string.pdf_opening);controls.addView(previous);controls.addView(label);controls.addView(next);root.addView(controls);setContentView(root);
        previous.setEnabled(false);next.setEnabled(false);
        worker.execute(()->{try{
            File dir=new File(getCacheDir(),"exports").getCanonicalFile();File candidate=new File(dir,getIntent().getStringExtra("file")).getCanonicalFile();
            if(!candidate.getParentFile().equals(dir))throw new IOException(tr("Ungültiger Dateipfad"));file=candidate;
            renderer=new PdfRenderer(ParcelFileDescriptor.open(file,ParcelFileDescriptor.MODE_READ_ONLY));
            runOnUiThread(()->{if(!closed)render(state==null?0:state.getInt("page",0));});
        }catch(Exception e){runOnUiThread(()->label.setText(R.string.pdf_open_error));}});
    }
    private int dp(int value){return Math.round(value*getResources().getDisplayMetrics().density);}
    private Button button(String text,Runnable action){
        Button b=new Button(this);b.setText(text);b.setAllCaps(false);b.setTextSize(14);b.setMinHeight(dp(48));b.setMinimumHeight(dp(48));b.setMinWidth(dp(64));b.setMinimumWidth(dp(64));b.setPadding(dp(12),0,dp(12),0);b.setStateListAnimator(null);
        android.graphics.drawable.GradientDrawable shape=new android.graphics.drawable.GradientDrawable();shape.setColor(Color.rgb(27,43,57));shape.setCornerRadius(dp(12));
        b.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(Color.rgb(55,93,91)),shape,null));
        b.setTextColor(new android.content.res.ColorStateList(new int[][]{{android.R.attr.state_enabled},{}},new int[]{Color.rgb(150,230,215),Color.rgb(111,129,145)}));
        b.setOnClickListener(v->action.run());return b;
    }
    private void render(int index){
        if(renderer==null||closed||index<0||index>=renderer.getPageCount())return;page=index;int ticket=++version;
        previous.setEnabled(false);next.setEnabled(false);label.setText(getString(R.string.pdf_page_number,index+1,renderer.getPageCount()));
        worker.execute(()->{try(PdfRenderer.Page p=renderer.openPage(index)){
            float scale=Math.min(2400f/p.getWidth(),3200f/p.getHeight());int w=Math.max(1,Math.round(p.getWidth()*scale)),h=Math.max(1,Math.round(p.getHeight()*scale));
            Bitmap bitmap=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);bitmap.eraseColor(Color.WHITE);p.render(bitmap,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            runOnUiThread(()->{if(closed||ticket!=version){bitmap.recycle();return;}image.setPage(bitmap);previous.setEnabled(page>0);next.setEnabled(page+1<renderer.getPageCount());});
        }catch(Exception e){runOnUiThread(()->{label.setText(R.string.pdf_page_error);previous.setEnabled(page>0);next.setEnabled(renderer!=null&&page+1<renderer.getPageCount());});}});
    }
    @Override protected void onSaveInstanceState(Bundle out){out.putInt("page",page);super.onSaveInstanceState(out);}
    @Override protected void onDestroy(){closed=true;version++;worker.execute(()->{if(renderer!=null)renderer.close();});worker.shutdown();image.clear();super.onDestroy();}
    private static final class ZoomPage extends View {
        private final RectF bounds=new RectF();private Bitmap bitmap;private final Paint paint=new Paint(Paint.FILTER_BITMAP_FLAG);private float zoom=1,dx,dy;
        private final ScaleGestureDetector scale;private final GestureDetector gesture;
        ZoomPage(Context context){super(context);scale=new ScaleGestureDetector(context,new ScaleGestureDetector.SimpleOnScaleGestureListener(){@Override public boolean onScale(ScaleGestureDetector d){zoom=Math.max(1,Math.min(5,zoom*d.getScaleFactor()));constrain();invalidate();return true;}});gesture=new GestureDetector(context,new GestureDetector.SimpleOnGestureListener(){@Override public boolean onDown(android.view.MotionEvent e){return true;}@Override public boolean onScroll(android.view.MotionEvent a,android.view.MotionEvent b,float x,float y){dx-=x;dy-=y;constrain();invalidate();return true;}@Override public boolean onDoubleTap(android.view.MotionEvent e){zoom=zoom>1?1:2.5f;dx=dy=0;invalidate();return true;}});}
        void setPage(Bitmap b){clear();bitmap=b;zoom=1;dx=dy=0;invalidate();}
        void clear(){if(bitmap!=null){bitmap.recycle();bitmap=null;}}
        private float fit(){return bitmap==null?1:Math.min((float)getWidth()/bitmap.getWidth(),(float)getHeight()/bitmap.getHeight());}
        private void constrain(){if(bitmap==null)return;float x=Math.max(0,(bitmap.getWidth()*fit()*zoom-getWidth())/2),y=Math.max(0,(bitmap.getHeight()*fit()*zoom-getHeight())/2);dx=Math.max(-x,Math.min(x,dx));dy=Math.max(-y,Math.min(y,dy));}
        @Override protected void onDraw(Canvas c){super.onDraw(c);if(bitmap==null)return;float f=fit()*zoom,w=bitmap.getWidth()*f,h=bitmap.getHeight()*f;bounds.set((getWidth()-w)/2+dx,(getHeight()-h)/2+dy,(getWidth()+w)/2+dx,(getHeight()+h)/2+dy);c.drawBitmap(bitmap,null,bounds,paint);}
        @Override public boolean onTouchEvent(android.view.MotionEvent e){scale.onTouchEvent(e);gesture.onTouchEvent(e);if(e.getAction()==MotionEvent.ACTION_UP)performClick();return true;}
        @Override public boolean performClick(){super.performClick();return true;}
    }
}
