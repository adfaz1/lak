package sa.lak.merchant;

import android.graphics.Color;
import android.view.View;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Colours the strips around the web view (behind the status and navigation bars) to match the app theme.
 * Android 15+ ignores status-bar colours; when the web view is inset instead of drawn edge-to-edge (older
 * WebView versions), those strips show the container's background, which would stay white in the dark theme.
 */
@CapacitorPlugin(name = "LakSystemArea")
public class SystemAreaPlugin extends Plugin {

    @PluginMethod
    public void setColor(PluginCall call) {
        final int color;
        try {
            color = Color.parseColor(call.getString("color", "#ffffff"));
        } catch (IllegalArgumentException e) {
            call.reject("invalid color");
            return;
        }
        getActivity().runOnUiThread(() -> {
            View parent = (View) getBridge().getWebView().getParent();
            if (parent != null) parent.setBackgroundColor(color);
            getActivity().getWindow().getDecorView().setBackgroundColor(color);
            call.resolve();
        });
    }
}
