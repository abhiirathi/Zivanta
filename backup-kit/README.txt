ZIVANTA DAILY BACKUP (Windows)
==============================

What it does
- Every day at the time you choose, it saves a full copy of Zivanta's data
  (patients, visits, bills, services, inventory, stock history, settings)
  as Zivanta-backup-YYYY-MM-DD.zip in the folder you choose.
- Each ZIP has one JSON file and one CSV (opens in Excel) per table.
- If the computer was off at backup time, the backup runs as soon as it is on again.
- Backups older than the number of days you choose are deleted automatically.
- A log of every run is in backup-log.txt in the same folder.

Install (once, on the clinic PC)
1. Unzip this folder anywhere (for example, Desktop).
2. Double-click "Install Zivanta Backup.bat".
   If Windows shows "Windows protected your PC", click "More info" > "Run anyway".
3. Choose the backup folder (any drive, e.g. D:\Zivanta Backups or a USB / external drive).
4. Enter the Zivanta username and password. They are checked first, then stored
   encrypted so only this Windows user can read them.
5. Pick the daily time (default 21:00) and how many days to keep (default 90).
   The first backup is taken immediately.

Back up right now
- Double-click "Back up Zivanta now.bat" inside the backup folder.

Change folder, time or password
- Run "Install Zivanta Backup.bat" again; it replaces the old settings.

Stop daily backups
- Double-click "Remove Zivanta Backup.bat". Existing backup files are kept.

Note: the PC must be connected to the internet at backup time.
