# Install the app

## The easy way: Microsoft Store

Install **Barnacle** from the [Microsoft Store](https://apps.microsoft.com/detail/9NTN6SD06B56). Windows trusts Store apps, so there are no warnings, and the Store keeps it up to date.

## From GitHub

For testers, or PCs without the Store:

1. Open the app's [Releases page on GitHub](https://github.com/daniel4testing/ic-voyage-tools/releases).
2. Under the newest version, click the file ending in **`-setup.exe`** to download it.
3. Open the downloaded file and follow the installer. It installs just for you, so it never asks for an administrator password.

After that, the app updates itself: when a new version is out, it offers **Install and restart**.

Small fixes (from 1.8) don't even need that. Barnacle downloads them by itself, also if you got it from the Microsoft Store, and uses them the next time it starts. When one is ready it says so, and **Restart now** uses it right away. **Settings** shows which fix you have next to the version, like "1.8.0, fix 2". To stop them, untick **Get small fixes by themselves** there.

## If Windows warns you (GitHub download)

The GitHub installer isn't "signed" with a paid Microsoft certificate, so Windows sometimes treats it with suspicion. The Microsoft Store version doesn't have this problem. You may see one of these.

### "Windows protected your PC" (a blue window)

Click **More info**, then **Run anyway**.

### "Couldn't download – Virus detected" (in Edge or Chrome)

This is a known false alarm. Microsoft Defender's automatic check flags many new, unsigned programs, usually as `Trojan:Win32/Wacatac.B!ml`. The **`!ml`** means "machine-learning guess", not a match with any known virus. The app's code is public on GitHub, and every installer is built there automatically, not on anyone's computer.

1. Open **Windows Security** (search for it in the Start menu) › **Virus & threat protection** › **Protection history**.
2. Click the entry for the app's installer, then **Actions** › **Allow on device**.
3. Download the installer again from the Releases page.

Only do this for the installer from your flag's official Releases page.

**Want to be sure the file is the real one?** Each release lists `SHA256SUMS.txt`, the file's fingerprint. In the Start menu, open **Windows PowerShell** and type (with your file's name):

```
Get-FileHash "$HOME\Downloads\IC.Voyage.Tools_1.2.1_x64-setup.exe"
```

The long code it shows should match the one in `SHA256SUMS.txt`.
