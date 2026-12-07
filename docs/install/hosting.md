# Choose a hosting template

Use the [Linux installer](with-your-agent.md) on a small virtual server if you want the built-in update, backup, restore and health commands. See [sizing](../operations/sizing.md) and [off-site backups](../operations/offsite.md). The templates below are for hosts that already manage container deployment and storage.

Use a verified Courses release image available to your own host. Tag a locally loaded image for a single-server Docker deployment, or use your private registry for multi-node hosting. Set `RUNTIME_IMAGE` to that exact image. Keep one database volume for each school. Direct your HTTPS route to the app on port 3000. Keep the database and worker internal.

## Keep uploads

Every template keeps uploads on a persistent volume mounted at `/var/lib/courses/media` in both the app and the worker, next to the database volume. Pictures, files and self-hosted videos stay there across redeploys and updates. The app writes uploads and stages videos there; the worker converts the staged videos from the same directory. Keep the volume even when you move finished files to S3 under **Admin → Media**, because videos are staged locally before conversion. Back up the media volume together with the database.

- Coolify, Dokploy and Portainer create a `media` volume in the stack.
- CapRover mounts the `<app>-media` volume in the app and its worker. Keep both on the same server.
- The Helm chart creates a `<release>-media` claim. See [Kubernetes](#kubernetes).

## Coolify

Create a **Docker Compose Empty** service and paste [the Coolify template](../../deploy/hosting/coolify/docker-compose.yml). Set the image and configure the app domain on port 3000. Coolify generates the database password, school secret and setup code. Save the value of `SERVICE_PASSWORD_64_SETUP` privately, deploy, then visit `/en/setup` or `/he/setup`. [Coolify Compose documentation](https://coolify.io/docs/knowledge-base/docker/compose)

## Dokploy

Use the [Dokploy blueprint](../../deploy/hosting/dokploy) with its Compose definition and `template.toml`. The blueprint assigns the app domain and generates credentials. Supply the private image in the deployment environment and read `SETUP_CODE` there. Deploy, open the school domain and enter the code on `/en/setup`. When importing the Compose file alone, supply `APP_URL`, `DB_PASSWORD`, `SECRET_KEY` and `SETUP_CODE` yourself. [Dokploy template examples](https://github.com/Dokploy/templates)

## CapRover

In **One-Click Apps / Databases**, use the template editor to paste [the one-click definition](../../deploy/hosting/caprover/courses.yml). Enter the image, save the generated setup code, and deploy the template. The app and worker each wait for a successful migration before starting. Enable HTTPS for the app and open `/en/setup`. The school URL must match the HTTPS domain in the application environment. [CapRover one-click apps](https://caprover.com/docs/one-click-apps)

## Portainer

Choose a **Docker Standalone** environment, add a stack, and paste [the Compose file](../../deploy/hosting/portainer/docker-compose.yml). In the stack environment set the image, `APP_URL` and independent values for `DB_PASSWORD`, `SECRET_KEY` and `SETUP_CODE`. Generate each with `openssl rand -hex 32`. Deploy the stack. The app binds loopback on `APP_PORT` (default 3000). Use your existing reverse proxy or an SSH tunnel to open `/en/setup` and claim the school. [Portainer stacks](https://docs.portainer.io/user/docker/stacks/add)

## Kubernetes

The [Helm chart](../../deploy/hosting/chart) creates an internal service, a persistent database and one school pod that runs the app and the worker side by side. Use a namespace with a default storage class. Give every node access to the same release image. Supply `imagePullSecrets` for private registry access. To try the wizard on your own workstation through a local port, use the commands below.

```sh
helm install school deploy/hosting/chart --namespace courses --create-namespace --set image=YOUR_PRIVATE_IMAGE
kubectl -n courses port-forward service/school 3000:3000
```

In another private terminal read the generated code, then open `http://localhost:3000/en/setup`.

```sh
kubectl -n courses get secret school-bootstrap -o jsonpath='{.data.SETUP_CODE}' | base64 -d
```

For a domain set `appUrl` to the exact HTTPS origin and configure your own ingress to the internal service. Keep the release name and namespace on upgrades so the chart can reuse the existing bootstrap secret. Retain the school key together with a backup of the data volume.

The app and worker share one pod because both read and write the same media volume: the app stages each video upload, then the worker converts it. One pod mounts one `ReadWriteOnce` claim, which every storage class supports, so uploads work on single-node and multi-node clusters without shared file storage. The pod is replaced on upgrade (`Recreate`), with a short pause while the new one starts. Set `media.size` (default `20Gi`), `media.storageClass` or `media.existingClaim` to use your own volume. The chart runs one school pod; it does not scale the app across pods. Back up the `<release>-media` claim with the database volume.

## What CI exercises

CI renders all three Compose files, verifies their service dependencies and setup-code wiring, checks CapRover's variable references and Dokploy's domain mapping, and lints Helm. It starts a disposable kind cluster, installs the release image with the chart, opens the setup form, and claims the school through the API with the chart-generated code. It then writes a file to the media volume, replaces the pod, and reads the file back from the worker. The template lint fails if the app or worker of any template lacks the shared media volume. Hosted control panels, DNS and certificate issuance need verification on the chosen host.
