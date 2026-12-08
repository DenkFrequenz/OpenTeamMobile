package de.openteam.mobile;
import android.content.Context;
import java.io.File;
final class FileCleanup {
    static void clean(Context context){new Thread(()->{
        File[] files=context.getCacheDir().listFiles();if(files!=null)for(File f:files)if(f.isFile()&&f.getName().startsWith("voice-")&&System.currentTimeMillis()-f.lastModified()>3600000)f.delete();
        File[] exports=new File(context.getCacheDir(),"exports").listFiles();if(exports!=null)for(File f:exports)if(f.isFile()&&System.currentTimeMillis()-f.lastModified()>86400000)f.delete();
    },"temporary-file-cleanup").start();}
}
