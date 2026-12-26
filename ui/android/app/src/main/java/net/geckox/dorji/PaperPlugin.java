package net.geckox.dorji;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.ContactsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.OutputStream;
import java.util.UUID;

/** Memos: through the print window of the phone, which also saves them as PDF, or straight to a thermal printer. And one contact out of the phone book. */
@CapacitorPlugin(name = "Paper", permissions = @Permission(alias = "printer", strings = { Manifest.permission.BLUETOOTH_CONNECT }))
public class PaperPlugin extends Plugin {

    /** What every thermal printer with Bluetooth listens to: the serial port. */
    private static final UUID SERIAL = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");

    @PluginMethod
    public void printers(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31 && getPermissionState("printer") != PermissionState.GRANTED) {
            requestPermissionForAlias("printer", call, "allowed");
            return;
        }
        BluetoothAdapter radio = radio();
        if (radio == null || !radio.isEnabled()) {
            call.reject("Bluetooth is off");
            return;
        }
        JSArray all = new JSArray();
        try {
            for (BluetoothDevice device : radio.getBondedDevices()) {
                JSObject one = new JSObject();
                one.put("name", device.getName() == null ? device.getAddress() : device.getName());
                one.put("address", device.getAddress());
                all.put(one);
            }
        } catch (SecurityException e) {
            call.reject("Not allowed");
            return;
        }
        JSObject answer = new JSObject();
        answer.put("printers", all);
        call.resolve(answer);
    }

    @PluginMethod
    public void send(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31 && getPermissionState("printer") != PermissionState.GRANTED) {
            requestPermissionForAlias("printer", call, "allowed");
            return;
        }
        BluetoothAdapter radio = radio();
        String address = call.getString("address", "");
        if (radio == null || !radio.isEnabled() || !BluetoothAdapter.checkBluetoothAddress(address)) {
            call.reject("Bluetooth is off");
            return;
        }
        byte[] data = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
        new Thread(() -> {
            try (BluetoothSocket socket = radio.getRemoteDevice(address).createRfcommSocketToServiceRecord(SERIAL)) {
                socket.connect();
                OutputStream out = socket.getOutputStream();
                // A small printer has little memory: a strip at a time, with a moment to print it.
                for (int at = 0; at < data.length; at += 1024) {
                    out.write(data, at, Math.min(1024, data.length - at));
                    out.flush();
                    Thread.sleep(25);
                }
                Thread.sleep(600);
                call.resolve();
            } catch (Exception e) {
                call.reject("The printer did not answer");
            }
        }).start();
    }

    @PermissionCallback
    private void allowed(PluginCall call) {
        if (getPermissionState("printer") != PermissionState.GRANTED) {
            call.reject("Not allowed");
        } else if ("send".equals(call.getMethodName())) {
            send(call);
        } else {
            printers(call);
        }
    }

    private BluetoothAdapter radio() {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        return manager == null ? null : manager.getAdapter();
    }

    /** The phone shows its own list and hands over only the one that was tapped, so no permission is needed. */
    @PluginMethod
    public void contact(PluginCall call) {
        startActivityForResult(call, new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI), "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        Uri one = result.getData() == null ? null : result.getData().getData();
        if (call == null) {
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK || one == null) {
            call.reject("Nobody was chosen");
            return;
        }
        String[] columns = { ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER };
        try (Cursor row = getContext().getContentResolver().query(one, columns, null, null, null)) {
            if (row == null || !row.moveToFirst()) {
                call.reject("Nobody was chosen");
                return;
            }
            JSObject answer = new JSObject();
            answer.put("name", row.getString(0));
            answer.put("phone", row.getString(1));
            call.resolve(answer);
        }
    }

    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name", "Dorji");
        getActivity().runOnUiThread(() -> {
            PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            PrintDocumentAdapter page = getBridge().getWebView().createPrintDocumentAdapter(name);
            manager.print(name, new Told(page, call), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).setMinMargins(PrintAttributes.Margins.NO_MARGINS).build());
        });
    }

    /** The page as the web view gives it. Only says when the print window has closed, for until then the page has to stay as it is. */
    private static class Told extends PrintDocumentAdapter {

        private final PrintDocumentAdapter page;
        private final PluginCall call;

        Told(PrintDocumentAdapter page, PluginCall call) {
            this.page = page;
            this.call = call;
        }

        @Override
        public void onStart() {
            page.onStart();
        }

        @Override
        public void onLayout(PrintAttributes before, PrintAttributes after, CancellationSignal cancel, LayoutResultCallback done, Bundle extras) {
            page.onLayout(before, after, cancel, done, extras);
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor to, CancellationSignal cancel, WriteResultCallback done) {
            page.onWrite(pages, to, cancel, done);
        }

        @Override
        public void onFinish() {
            page.onFinish();
            call.resolve();
        }
    }
}
