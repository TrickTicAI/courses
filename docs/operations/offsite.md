# Keep a backup away from the server

Use the installer on a Linux host with Docker, the AWS CLI, age and a user systemd timer. Choose an S3-compatible store on a different machine. Create a bucket and a separate prefix for this school. Give its backup credentials permission to list that prefix and read, write and delete objects there. Allow multipart uploads for large schools.

1. On a device you control, run `age-keygen -o school-recovery.age`. Put this private file somewhere you can recover if the entire server disappears. Copy only the printed public recipient, beginning with `age1`, to the school host.
2. Create a private JSON file and run `chmod 600 backup-store.json`. Fill in the fields below with your own values. Keep a recovery copy of the file separately. The prefix selects what this installation may prune.
3. On first install set `COURSES_OFFSITE_CONFIG` to the absolute file path. On an existing installation run `./courses install --offsite-config /absolute/path/to/backup-store.json`. The installer enables a daily user timer with a staggered start. Use a service account whose user manager runs after logout and boot. Your system administrator can enable lingering for this account with `loginctl enable-linger USER`.
4. Run `./courses backup-offsite` for the first backup. Check **System health** for the success time. To inspect the timer locally, run `systemctl --user list-timers 'courses-*-backup.timer'`.

```json
{
  "endpoint": "https://storage.example.com",
  "region": "us-east-1",
  "bucket": "school-backups",
  "prefix": "my-school",
  "accessKey": "YOUR_ACCESS_KEY",
  "secretKey": "YOUR_SECRET_KEY",
  "recipient": "YOUR_PUBLIC_AGE_RECIPIENT",
  "keep": 14
}
```

Each run takes a PostgreSQL dump with all course data and uploaded attachment bytes, plus the bootstrap settings that open encrypted site settings. It encrypts the archive with the public recipient before uploading. A successful upload prunes the oldest matching backups in this prefix beyond `keep`. Local backups created by `./courses backup` use the ordinary local backup directory. Protect the installation directory and reserve space for the temporary backup.

A failed upload is visible on **System health**. A school with backups enabled is overdue after 36 hours without a success. The hourly worker inspection emails active owners when SMTP is configured. For a continuing problem it sends at most one successful warning per day. Check the timer, available disk space, bucket access and the stored public recipient. After correcting the issue run `./courses backup-offsite` again.

## Restore on another server

Install a fresh school on the destination at the backed-up release, keeping it private while you recover. Retrieve your private age identity and the store configuration from their recovery locations. From the new installation directory run one restore command.

```sh
./courses restore-offsite --offsite-config /secure/backup-store.json --identity /secure/school-recovery.age
```

The command selects the newest snapshot. To choose another, add `--snapshot OBJECT_FILENAME.tar.age` using the filename in your bucket. It downloads and decrypts locally, restores into a separate database, then switches after the dump loads. Your destination keeps its own address, database login and volume. Run `./courses health`, sign in, and open a known course attachment before directing users to the replacement. Re-enable the daily timer at the destination. Remove the private identity from the recovered server once you have secured it on your recovery device.

CI runs the complete backup and restore commands against a local SeaweedFS S3 store, removes the source stack, data volume and installation directory, then compares the restored course title and attachment bytes on a fresh stack.
