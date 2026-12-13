import fs from "node:fs";
import path from "node:path";

const androidMainDir = path.resolve("src-tauri/gen/android/app/src/main");
const manifestPath = path.join(androidMainDir, "AndroidManifest.xml");
const xmlDir = path.join(androidMainDir, "res/xml");
const kotlinActivityPath = path.join(
  androidMainDir,
  "java/com/dat98/personalwallet/MainActivity.kt"
);

if (!fs.existsSync(manifestPath)) {
  console.error("Không tìm thấy AndroidManifest.xml tại:", manifestPath);
  process.exit(1);
}

// 1. Bổ sung quyền REQUEST_INSTALL_PACKAGES và kiểm tra FileProvider trong AndroidManifest.xml
let manifest = fs.readFileSync(manifestPath, "utf8");
if (!manifest.includes("android.permission.REQUEST_INSTALL_PACKAGES")) {
  manifest = manifest.replace(
    "<application",
    '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n\n    <application'
  );
}

let xmlResourceName = "file_paths";
const existingResourceMatch = manifest.match(
  /android:name="android\.support\.FILE_PROVIDER_PATHS"[\s\S]*?android:resource="@xml\/([a-zA-Z0-9_]+)"/
);
if (existingResourceMatch && existingResourceMatch[1]) {
  xmlResourceName = existingResourceMatch[1];
} else if (!manifest.includes("androidx.core.content.FileProvider")) {
  const providerBlock = `
        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/${xmlResourceName}" />
        </provider>`;
  manifest = manifest.replace("</application>", `${providerBlock}\n    </application>`);
}

fs.writeFileSync(manifestPath, manifest, "utf8");

// 2. Đảm bảo tệp res/xml/<xmlResourceName>.xml cho phép chia sẻ cache/updates/
fs.mkdirSync(xmlDir, { recursive: true });
const xmlFilePath = path.join(xmlDir, `${xmlResourceName}.xml`);
if (fs.existsSync(xmlFilePath)) {
  let xmlContent = fs.readFileSync(xmlFilePath, "utf8");
  if (!xmlContent.includes('path="updates/"')) {
    xmlContent = xmlContent.replace(
      "</paths>",
      '    <cache-path name="updates" path="updates/" />\n</paths>'
    );
    fs.writeFileSync(xmlFilePath, xmlContent, "utf8");
  }
} else {
  const xmlContent = `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <cache-path name="updates" path="updates/" />
</paths>
`;
  fs.writeFileSync(xmlFilePath, xmlContent, "utf8");
}

// 3. Ghi MainActivity.kt bổ sung JavascriptInterface PersonalWalletAndroid.installApk(apkPath)
fs.mkdirSync(path.dirname(kotlinActivityPath), { recursive: true });
const kotlinSource = `package com.dat98.personalwallet

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.FileProvider
import java.io.File

class MainActivity : TauriActivity() {
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(ApkInstallerBridge(), "PersonalWalletAndroid")
  }

  inner class ApkInstallerBridge {
    @JavascriptInterface
    fun installApk(apkPath: String): String {
      return try {
        val file = File(apkPath)
        if (!file.exists()) {
          return "ERROR:Không tìm thấy tệp APK đã tải."
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
          val settingsIntent = Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:$packageName")
          ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
          startActivity(settingsIntent)
          return "NEED_PERMISSION"
        }

        val apkUri = FileProvider.getUriForFile(
          this@MainActivity,
          "$packageName.fileprovider",
          file
        )
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
          setDataAndType(apkUri, "application/vnd.android.package-archive")
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivity(installIntent)
        "OK"
      } catch (e: Exception) {
        "ERROR:" + (e.message ?: "Không thể mở trình cài đặt APK.")
      }
    }
  }
}
`;
fs.writeFileSync(kotlinActivityPath, kotlinSource, "utf8");
console.log("Đã patch Android In-App Updater thành công:", { manifestPath, xmlFilePath, kotlinActivityPath });
