package com.financas.controle;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.vosk.Model;
import org.vosk.Recognizer;
import org.vosk.android.StorageService;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.Assert.*;
@RunWith(AndroidJUnit4.class)
public class OfflineBatataModelTest {
 @Test public void portugueseModelLoadsAndAcceptsAudio() throws Exception {
  CountDownLatch latch=new CountDownLatch(1);
  AtomicReference<Model> model=new AtomicReference<>();
  AtomicReference<Exception> error=new AtomicReference<>();
  StorageService.unpack(InstrumentationRegistry.getInstrumentation().getTargetContext(),"model-pt","qa-model-pt",m->{model.set(m);latch.countDown();},e->{error.set(e);latch.countDown();});
  assertTrue("Model load timed out",latch.await(90,TimeUnit.SECONDS));
  assertNull("Model initialization failed",error.get());
  assertNotNull(model.get());
  try(Model m=model.get();Recognizer rec=new Recognizer(m,16000f)){
   rec.acceptWaveForm(new byte[32000],32000);
   assertNotNull(rec.getFinalResult());
  }
 }
}
