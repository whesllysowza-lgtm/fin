package com.financas.controle;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import androidx.core.app.NotificationCompat;

final class FinanceNotification {
    private FinanceNotification() {}

    static NotificationCompat.Builder builder(Context context, String channel) {
        NotificationCompat.Builder notification = new NotificationCompat.Builder(context, channel)
                .setSmallIcon(R.drawable.ic_finance_status)
                .setColor(Color.rgb(8, 117, 111));
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = 2;
        Bitmap logo = BitmapFactory.decodeResource(context.getResources(),
                R.drawable.finance_premium_petrol, options);
        if (logo != null) notification.setLargeIcon(logo);
        return notification;
    }
}
