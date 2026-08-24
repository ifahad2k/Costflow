# CostFlow — Job Order Costing

CostFlow is a professional job-order costing web application implementing Module 3 of the Accounting Software Build Project. It records production jobs, direct materials, direct labor, machine activity, and actual manufacturing overhead. From those records it automatically produces job cost sheets, applied-overhead totals, overhead variance, work in process, and Cost of Goods Manufactured schedules.

## Run locally

1. Open a terminal in this `app` folder.
2. Run `npm install` if dependencies have not been installed.
3. Run `npm run dev`.
4. Open `http://localhost:3000`.

The local development version uses the app's API data provider. Every displayed accounting result is calculated from stored job and cost records rather than hardcoded totals.

## Published Firebase version

The production build is hosted at [accounting-jobcosting.web.app](https://accounting-jobcosting.web.app/) and stores the shared company workspace in Cloud Firestore. Jobs and accounting records therefore remain available across browsers and devices. Firestore updates use transactions so simultaneous edits cannot silently overwrite one another.

Run `npm run build:firebase` to rebuild the Firebase bundle. The Firebase project and hosting target are defined in `.firebaserc` and `firebase.json`.

## Main workflow

1. Configure the predetermined overhead rate in **Overhead**.
2. Create a production job in **Jobs**.
3. Record direct materials, direct labor, or machine hours in **Cost entries**.
4. Open the job to review its automatic Job Cost Sheet.
5. Mark the job completed when production finishes.
6. Enter actual manufacturing overhead in **Overhead**.
7. Select a period and review the individual COGM, overhead-variance, or finished-job reports in **Reports**.

The built-in guided tour explains this workflow inside the application without changing accounting data. The interface supports light and dark themes and responsive desktop/mobile layouts.

## Accounting assumptions

- Applied overhead uses one allocation base per job: direct labor hours, direct labor cost, or machine hours.
- Each job snapshots the overhead basis and rate that existed when it was created. A new rule can optionally be applied to active jobs while completed jobs remain preserved.
- Machine-hour entries are accepted only for jobs whose saved allocation base is machine hours.
- Overhead variance equals actual overhead minus applied overhead. A positive amount is under-applied; a negative amount is over-applied.
- COGM equals beginning WIP plus manufacturing costs added during the period, less ending WIP.
- Currency is configurable and defaults to Bangladeshi taka.

## Quality checks

- `npm test` runs a production build, rendered-page check, migration checks, and accounting calculation tests.
- `npm run lint` runs code-quality and accessibility checks.
- `npm run build:firebase` creates the static Firebase Hosting bundle in `firebase-dist`.
