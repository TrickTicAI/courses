# Choose a server size

The smallest supported starting size for one small school is **2 vCPUs and 2 GiB RAM** with a pre-built release image. Budget disk separately for PostgreSQL, course files, logs and backup staging. A restore temporarily needs both the current and replacement database, the downloaded encrypted file and the local decrypted backup. Check available space on the System health page before restoring a large school.

On 2 December 2026 the production app, PostgreSQL and job worker ran on Linux amd64 under Docker CPU limits totaling two cores and memory limits totaling 1.5 GiB, leaving 512 MiB of the starting size for the operating system. This measures the application containers on a shared host. It does not include a hosting control panel, Kubernetes control plane, build tools or a reverse proxy.

| Workload | Average CPU in cores | Median container memory | Peak sampled container memory |
| --- | ---: | ---: | ---: |
| Idle for 60 seconds | 0.054 | 212 MiB | 245 MiB |
| Four clients, 600 requests | 1.093 | 265 MiB | 284 MiB |

Four concurrent clients repeatedly read the English home page, English and Hebrew catalogs, and the readiness endpoint. All responses succeeded. The requests finished in 3.6 seconds with a 43 ms 95th percentile. The test school had one owner and an empty catalog. Larger catalogs, simultaneous learners, backup windows and video delivery require their own measurement.

The previous three-second health probes used 0.120 cores while idle in the same experiment. The installer now keeps three-second probes during startup and checks healthy containers every 30 seconds. Completed worker heartbeat jobs expire after two minutes.

Reproduce the workload on a disposable loopback install with `python3 deploy/hosting/measure.py --install-dir /absolute/path/to/installation`. The script samples cgroup v2 memory charges, including page cache, and process CPU time for the three running containers. The app, worker and database were limited to 768, 256 and 512 MiB and 1.0, 0.35 and 0.65 cores respectively.
