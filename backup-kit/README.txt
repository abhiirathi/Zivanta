ZIVANTA DAILY BACKUP (Windows)
==============================

What it does
- Every day at 7:00 PM, by itself, it saves a full copy of Zivanta's data
  (patients, visits, bills, services, inventory, stock history, settings)
  as Zivanta-backup-YYYY-MM-DD.zip in the folder you choose.
- Each ZIP has one JSON file and one CSV (opens in Excel) per table.
- If the computer was off at backup time, the backup runs as soon as it is on again.
- Backups older than 90 days are deleted automatically.
- It runs hidden in the background: no windows, no prompts, nothing to export.
- A log of every run is in backup-log.txt in the same folder.

Install (once, on the clinic PC)
1. Unzip this folder anywhere (for example, Desktop).
2. Double-click "Install Zivanta Backup.bat".
   If Windows shows "Windows protected your PC", click "More info" > "Run anyway".
3. Choose the backup folder (any drive, e.g. D:\Zivanta Backups or a USB / external drive).
4. Enter the Zivanta username and password. They are checked first, then stored
   encrypted so only this Windows user can read them.
   That's all: the first backup is taken immediately, then every day at 7:00 PM.

Also in the cloud
- Independently of this PC, Zivanta itself takes a backup every day at 7:00 PM
  and keeps 30 days. The owner can download any day from Settings > Backups.

Back up right now
- Double-click "Back up Zivanta now.bat" inside the backup folder.

Change folder or password
- Run "Install Zivanta Backup.bat" again; it replaces the old settings.

Stop daily backups
- Double-click "Remove Zivanta Backup.bat". Existing backup files are kept.

Note: the PC must be connected to the internet at backup time.
