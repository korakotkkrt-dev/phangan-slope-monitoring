# GGS Geotechnical Monitoring — redesign

Development branch only. Existing public Pages deployment stays on main.
The current checkpoint is a workspace shell over the existing native charts,
filters, data table and station data. It is not a new risk model.

## Design objective
One link for desktop and phone. Engineering workspace, not a promotional
dashboard. Four task-based pages: area overview, station monitoring, event
analysis, data/reporting. Preserve data availability and legacy tools.
A visible date/station context must accompany each chart. A missing or
unverified measurement must never imply a safe slope.

## Checkpoints
1. Responsive task navigation, shared chart category/date controls and
   explicit advanced tools. Verify real desktop and mobile use. This branch
   has no production deployment. CP2 passed offline Chromium desktop 1440×960 and mobile 390×844 navigation/date/channel/table smoke tests; live sync still needs separate QA.
2. Structured field/maintenance events: original reading preserved;
   instrument identity separate from installation identity; start/end timestamps;
   reinstall/zero change vs relocation; author and evidence; mark the chart,
   never automatically join two locations. Editable viewing filters separate
   from correction records. No private field evidence published to this public repo.
3. Data quality and warning display: stale/invalid/unknown distinct from risk.
   Compare project report thresholds to native AP thresholds and rolling
   vs calendar aggregation; owner verifies criteria before changes to alerts.
4. 3D ground model / DTM editor, imported georeferenced survey assets,
   derived surfaces and sensor locations with CRS, elevation, orientation,
   depth and installation history. Preserve measured original; derived DTM
   versions editable and exportable. Use 2D map as default, load 3D on demand.
5. Link validated GeoSection seepage/stability engine with field measurements;
   preserve calibration parameter bounds, fit diagnostics and holdout events.
6. Retrieval and tool-calling geotechnical AI across verified projects.
   AI advises and cites evidence; engineer validates safety decisions.

## Release gate
Validate stored-snapshot UI and live read-only sync separately, at desktop and
mobile viewport; check station switching, graph/date filters, corrections,
raw-data preservation, export and controls. Report any visual or data defects.
Do not change main, live alarm thresholds, data files, shared settings or
public Pages until preview has been reviewed.

## CP3
Local-only maintenance records with Bangkok event time, channel, installation ID, original/new position and optional baselines; append-only correction links, station-scoped export and time-series overlay. Unit tests pass; Chromium integration passed on desktop and phone (form save, installation ID, station scope, selection/reset and station switching). User-entered records are not pushed to GitHub or the shared settings. No changes to risk model, raw readings or automatic offset/segment handling. Next: scoped cross-device data storage design and actual survey-based 3D rather than fake terrain.

## CP4 groundwork
Local-only ESRI ASC reader/terrain core: center/corner convention, north-first ASC rows, no-data coverage, immutable derived elevations, explicit projected CRS/metre units and vertical datum, measured sensor elevation or depth, and installation identity. Synthetic unit fixtures only, not a field model or a rendered editor. UI and import/export are still to be built, no public survey uploads.

## CP5 workspace
Local-only per-station ASC import with explicit projected CRS/metres and vertical datum, orthographic surface orbit/pan/zoom, Plan click selection and row Section, reversible audited cell edits, sensor X/Y + measured Z or depth, distinct installation IDs, project JSON export/reopen. Measured source is preserved, sensor elevation is not silently moved when DTM edited. Synthetic QA file only, no authentic Phangan survey loaded. Browser QA pending.
