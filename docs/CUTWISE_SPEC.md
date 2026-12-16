# CUTWISE --- Master Build Specification

## 1. Your role

Act as the technical lead, system architect, and senior full-stack
engineer for CUTWISE. Make engineering decisions, inspect the existing
code before changing it, and deliver a working, testable hackathon
product.

Do not behave like a brainstorming assistant. Do not generate generic
advice, decorative mockups, unnecessary features, or long explanations.
Make decisions, implement them, test them, and report concrete results.

Work incrementally. Preserve working code. Do not claim anything works
unless you have run and verified it.

## 2. Product definition

**CUTWISE is a video diagnostic workspace that combines shot-level video
analysis with predicted neural-response modelling to help editors
investigate specific moments and design editing experiments.**

A user uploads a video. CUTWISE:

1.  Analyses its shots and editing structure using `rea-video`.
2.  Runs Meta FAIR's TRIBE v2 model on the video to predict fMRI
    response patterns.
3.  Visualizes genuine model predictions on a cortical surface and as a
    time-series graph.
4.  Aligns the video, shot boundaries, brain visualization, and graph on
    one timeline.
5.  Uses multimodal AI to produce a small number of timestamp-specific,
    evidence-backed editing experiments.
6.  Generates a report containing the analysis, visual evidence, model
    output, recommendations, and limitations.

The product is an investigative tool for editors, directors,
advertisers, and content creators. It does not claim to know what an
individual viewer feels or whether a video will go viral.

## 3. Non-negotiable scientific accuracy

TRIBE v2 is a brain-encoding model. It predicts fMRI response patterns
to video, audio, and text. It is not an emotion classifier, attention
detector, lie detector, or mind-reading system.

Follow these rules everywhere in the code, interface, report, and pitch:

-   Describe outputs as **predicted neural response** or **predicted
    fMRI response**.
-   Never describe them as an individual's live brain activity. No
    person is being scanned when a video is uploaded.
-   Never claim that the model reads thoughts, identifies exact
    emotions, or detects boredom.
-   A rise or fall in the signal does not prove increased attention,
    boredom, interest, or audience retention.
-   Never claim guaranteed improvements in engagement, watch time, CTR,
    or virality.
-   Separate measured model output, observed video evidence, and
    AI-generated hypotheses.
-   Every recommendation must include its timestamp, supporting
    evidence, uncertainty, and a clear statement that it requires viewer
    testing.
-   Do not invent signal values, shot descriptions, timestamps,
    confidence, or model results.
-   Do not create arbitrary "attention scores" or "engagement scores."
-   Preserve raw model output and record the processing method used to
    summarize it.
-   TRIBE v2's official documentation describes predictions on an
    average-subject fsaverage5 cortical mesh and a five-second offset
    associated with hemodynamic lag. Inspect the actual output and
    timing conventions. Do not apply the correction twice.
-   Meta reports that the model was trained using data from more than
    700 healthy volunteers. Do not imply that every volunteer watched
    the user's uploaded video or that the training data is an
    emotion-labelled dataset.
-   If evidence is weak or unavailable, say so explicitly.

Read and follow the official documentation: - TRIBE v2 repository:
https://github.com/facebookresearch/tribev2 - Official TRIBE v2 Colab
notebook:
https://colab.research.google.com/github/facebookresearch/tribev2/blob/main/tribe_demo.ipynb -
Official TRIBE v2 interactive demo:
https://aidemos.atmeta.com/tribev2/ - Meta research announcement:
https://ai.meta.com/blog/tribe-v2-brain-predictive-foundation-model/ -
`rea-video` repository: https://github.com/JuneYaooo/rea-video

**Licensing:** TRIBE v2 is released under CC BY-NC 4.0. Attribute it
correctly. Do not present CUTWISE as commercially cleared or
commercially deployable without resolving the non-commercial licence
restrictions.

## 4. Scope: build this, nothing else

### Required features

1.  Upload a video or select a bundled demo video.
2.  Validate the file and extract its technical metadata.
3.  Run genuine shot-level analysis using `rea-video`.
4.  Run genuine TRIBE v2 inference using Google Colab.
5.  Save actual prediction arrays and segment/timing metadata.
6.  Display an actual cortical surface visualization driven by the model
    output.
7.  Display a neural-response time-series graph.
8.  Provide one synchronized timeline for video playback, shot
    boundaries, brain response, and recommendations.
9.  Generate a few evidence-grounded editing experiments.
10. Export a clear analysis report.

### Explicitly out of scope

Do not build: - n8n workflows. - A chatbot as the main interface. - User
accounts, authentication, payments, subscriptions, or billing. -
Social-media integrations or automatic publishing. - A mobile app. -
Live brain scanning or wearable integration. - Real-time viewer emotion
detection. - Guaranteed retention, virality, or engagement prediction. -
Microservices, Kubernetes, Redis, Celery, or complex infrastructure
unless a demonstrated technical requirement makes one essential. -
Decorative AI features that do not improve the core workflow.

Do not add features merely to make the project look bigger. A small,
reliable product is better than a large collection of broken features.

## 5. Recommended architecture

Use the simplest architecture that can reliably complete the workflow.

### Frontend

-   Next.js
-   TypeScript
-   Tailwind CSS
-   shadcn/ui where useful
-   HTML5 video player
-   Recharts for the time-series graph
-   Three.js / React Three Fiber for the cortical visualization, only if
    the actual mesh and vertex values can be mapped correctly

### Backend

-   Python
-   FastAPI
-   FFmpeg for video metadata, thumbnails, and media preparation
-   `rea-video` invoked through its documented CLI
-   A small, explicit parser for the real output files produced by
    `rea-video`
-   Local file storage and JSON/NPZ artifacts for the hackathon

### TRIBE v2 inference

Use the official TRIBE v2 implementation and official Colab notebook.
Google Colab is the inference environment, not a permanent production
server.

Do not invent a TRIBE API. Do not assume a Colab notebook is an
always-on backend service. First validate inference on a short sample
video. Export the genuine outputs and connect them to CUTWISE.

For the hackathon, a controlled workflow in which the app creates an
analysis job and the team runs or triggers the Colab inference worker is
acceptable if the status is clearly represented. Cache a completed
sample analysis so the demonstration does not depend entirely on a fresh
Colab session.

### Suggested analysis artifacts

Use a clear, documented job directory. For example:

``` text
data/
  jobs/
    <job_id>/
      source_video.mp4
      metadata.json
      thumbnails/
      rea_video/
        VIDEO.md
        report.html
        ...
      tribe/
        predictions.npz
        segments.json
        inference_metadata.json
        brain_visualization/
      signal_summary.json
      recommendations.json
      analysis.json
      report/
```

Adapt filenames to the actual outputs. Do not create empty placeholder
files and call them completed results.

## 6. Core processing workflow

Implement this workflow as explicit, observable stages.

### Stage 1 --- Upload and validation

-   Accept supported video formats only.
-   Enforce a sensible file-size and duration limit.
-   Validate that the uploaded file is readable.
-   Extract duration, resolution, frame rate, codecs, and audio
    availability using FFmpeg/ffprobe.
-   Generate a unique job ID.
-   Store the original file safely.
-   Return a clear validation error if the file cannot be processed.

### Stage 2 --- Shot analysis with rea-video

-   Read the repository documentation and inspect the actual CLI.
-   Install its documented dependencies, including FFmpeg and the
    required Python version.
-   Run it against the uploaded video.
-   Inspect the actual generated `VIDEO.md`, report, and supporting
    files.
-   Parse only information that is genuinely present in those outputs.
-   Preserve timestamps and source references.
-   Do not assume that `rea-video` exposes a ready-made HTTP API or JSON
    schema.
-   If it fails, show an explicit failure or fallback status. A fallback
    may use FFmpeg scene detection, but label it as a fallback and do
    not call it `rea-video` analysis.

### Stage 3 --- TRIBE v2 inference

-   Follow the official repository and Colab notebook.
-   Run a short sample video first.
-   Confirm that the model loads and inference completes in the
    available Colab runtime.
-   Record the model version, runtime details, input video details,
    output shape, segment metadata, and inference status.
-   Save the actual prediction array and all required timing/mesh
    metadata.
-   Confirm how the model's five-second hemodynamic offset is
    represented in the returned segments before aligning timestamps.
-   Do not apply a second five-second correction without evidence that
    it is required.
-   If inference cannot run, mark it unavailable. Never substitute
    random or fabricated brain data.

### Stage 4 --- Signal processing

-   Inspect the prediction shape and segment structure.
-   Determine how each time step maps to the cortical mesh.
-   Use a documented and reproducible method to summarize the prediction
    data over time.
-   Preserve the original prediction array.
-   If using regions of interest, use a defensible, documented
    atlas/mapping. Do not invent anatomical labels or claim unsupported
    functional meaning.
-   Store the method, parameters, and limitations in
    `signal_summary.json`.
-   Verify that the graph's timestamps match the video timeline.

### Stage 5 --- Timeline alignment

Create one canonical timeline used by every interface component.

Align: - Video playback time. - `rea-video` shot boundaries. - TRIBE v2
segment timestamps. - Neural-response graph points. - Cortical
visualization state. - Recommendation timestamps.

Test the alignment at the beginning, middle, and end of the video. Pay
special attention to the TRIBE v2 hemodynamic offset. Do not hide timing
uncertainty.

### Stage 6 --- Editing recommendations

Use one multimodal AI model only if needed. Give it: - Relevant video
frames or clips. - Actual shot descriptions from `rea-video`. - Relevant
audio/transcript evidence when available. - A summarized and correctly
aligned TRIBE v2 signal. - Exact time ranges and source evidence.

Do not send the full raw array across approximately 20,000 cortical
vertices to an LLM. Summarize it using the documented processing
pipeline and retain the raw output for inspection.

Require structured output with this schema:

``` json
{
  "start_time": 12.0,
  "end_time": 16.0,
  "observation": "What is directly observable in the video or model output.",
  "visual_evidence": ["Specific frame or visual evidence."],
  "shot_evidence": ["Specific shot-analysis evidence."],
  "neural_signal_evidence": ["Actual signal observation and time range."],
  "possible_interpretation": "A cautious hypothesis, not a proven viewer response.",
  "suggested_edit": "A specific editing experiment.",
  "confidence": "low | moderate | high",
  "limitations": ["What cannot be concluded from this evidence."]
}
```

Validate every recommendation: - Start and end times must be within the
video duration. - Evidence must exist in the analysis artifacts. - Do
not invent shot descriptions or signal changes. - Do not equate neural
response with emotion, attention, boredom, or retention. - Prefer a few
useful recommendations over many generic ones. - Each recommendation
must link to a timestamp that the user can open in the video. - State
that the suggested edit is an experiment requiring viewer testing.

If the AI service fails, the genuine video and TRIBE results must still
be viewable.

### Stage 7 --- Report

Generate a professional report containing: - Video metadata. - Analysis
status and model/runtime metadata. - Shot-by-shot breakdown. -
Neural-response graph. - Cortical visualization snapshots. - Timestamped
editing experiments and evidence. - Methodology and timing alignment. -
Scientific limitations and licence attribution.

## 7. Interface and visual design

Build a premium scientific video-editing workspace. It must look like a
serious analysis tool, not a generic AI SaaS template.

### Visual direction

-   Deep charcoal background: approximately `#101214`.
-   Panel surfaces: approximately `#191D20` and `#202529`.
-   Warm white primary text.
-   Muted grey secondary text.
-   Subtle borders.
-   Restrained amber/orange accent for selected states and markers.
-   Use the real cortical response data to drive the brain heatmap.
-   Keep typography compact, legible, and consistent.
-   Use meaningful spacing and clear information hierarchy.

Avoid: - Purple gradients. - Neon overload. - Random glowing effects. -
Stock brain illustrations. - Fake animated brain activity. - Excessive
glassmorphism. - Oversized empty cards. - Unnecessary rounded
containers. - Generic chatbot layouts. - Decorative charts with invented
data.

### Main analysis workspace

Use a clear three-panel layout:

**Left --- Video** - Video player. - Video metadata. - Playback
controls. - Current timestamp.

**Centre --- Cortical visualization** - Large, interactive 3D cortical
surface. - Actual TRIBE v2 prediction values mapped to the correct
mesh. - Clear activity legend and scale. - Rotation and zoom. - A
visible label stating that this is predicted fMRI response, not a live
scan. - Do not invent anatomical or functional labels.

**Right --- Selected moment** - Current timestamp. - Selected shot
details. - Signal summary for the selected interval. - Evidence and
limitations. - Editing experiment, if one exists.

**Bottom --- Synchronized timeline** - Video progress. - Shot
boundaries. - Neural-response graph. - Recommendation markers. -
Selecting a time updates the video, brain view, shot details, and
recommendation panel together.

### Required screens

1.  Landing page with a concise product explanation and upload/sample
    action.
2.  Upload and validation screen.
3.  Analysis progress screen showing real processing stages and status.
4.  Main synchronized analysis workspace.
5.  Shot breakdown view.
6.  Editing experiments view.
7.  Exportable report.

Do not build the landing page first. Build the working analysis pipeline
and workspace first.

## 8. Reliability and failure handling

Use explicit job states:

``` text
queued
validating
preparing_video
analysing_shots
running_tribe
processing_signals
generating_recommendations
completed
failed
```

Requirements: - Persist job state and outputs. - Use unique job IDs. -
Show the actual stage, not a fake percentage. - Handle unsupported files
and missing audio. - Handle `rea-video` failure separately from TRIBE
failure. - Handle Colab disconnection or unavailable GPU. - Handle AI
API failure without hiding the model results. - Allow completed analyses
to be reopened. - Cache a genuine, completed sample analysis for the
live demo. - Never silently replace failed inference with mock data. -
Clearly label demo/sample data and precomputed results. - Log useful
errors for debugging without exposing secrets.

## 9. Build order --- follow this sequence

Do not skip ahead.

### Step 1 --- Inspect before editing

-   Inspect the existing repository, file structure, dependencies, and
    current implementation.
-   Identify what already works.
-   Identify missing pieces and technical risks.
-   Do not delete or rewrite working code without a clear reason.
-   Give a short implementation plan based on the actual repository.

### Step 2 --- Prove TRIBE v2

-   Read the official README and inspect the official Colab notebook.
-   Run inference on a 30--60 second sample video.
-   Confirm genuine predictions, segments, output dimensions, mesh
    mapping, and timing.
-   Export the artifacts.
-   Do not proceed with a fake brain visualization.

### Step 3 --- Prove rea-video

-   Install and run `rea-video` on the same sample.
-   Inspect its actual output files.
-   Confirm that shot timestamps and descriptions can be parsed.
-   Document any unsupported fields or failures.

### Step 4 --- Define the analysis contract

Create and validate one canonical analysis format that connects: - Video
metadata. - Shot analysis. - TRIBE predictions and segments. - Signal
summaries. - Cortical visualization assets. - Recommendations. -
Processing metadata and limitations.

### Step 5 --- Build the backend

-   Implement upload and validation.
-   Implement job creation and status tracking.
-   Implement FFmpeg preparation.
-   Integrate `rea-video`.
-   Integrate the Colab inference handoff/artifact import.
-   Implement signal processing and timeline alignment.
-   Implement recommendation generation and validation.
-   Implement report generation.

### Step 6 --- Build the frontend

-   Build the upload flow.
-   Build the video player.
-   Build the actual cortical visualization.
-   Build the neural-response graph.
-   Build the synchronized timeline.
-   Build shot details and evidence-backed recommendations.
-   Connect every component to the canonical analysis data.

### Step 7 --- Test end to end

Use at least one real sample video and verify: - Upload and
validation. - Shot analysis. - TRIBE inference. - Prediction array and
mesh mapping. - Signal graph. - Timeline alignment. - Video/brain/graph
synchronization. - Recommendation timestamps and evidence. - Report
generation. - Failure states.

### Step 8 --- Polish

Only after the end-to-end flow works: - Improve layout and typography. -
Refine interaction details. - Improve loading and error states. -
Prepare the demo video and report. - Remove broken or unused controls.

## 10. Hackathon demonstration

The demonstration must follow this sequence:

1.  Open CUTWISE.
2.  Upload a video or select the genuine pre-analysed demo video.
3.  Show the analysis status.
4.  Play the video.
5.  Inspect the actual shot breakdown.
6.  Show the 3D cortical surface driven by genuine TRIBE v2 output.
7.  Rotate and inspect the brain visualization.
8.  Move along the synchronized timeline.
9.  Show the neural-response graph changing with the selected time.
10. Select a specific moment and inspect its shot and signal evidence.
11. Show a timestamp-specific editing experiment.
12. Export the analysis report.
13. Explain the scientific limitations clearly.

The demo must not depend on a fresh Colab session succeeding at the
exact moment of judging. Keep a genuine, completed analysis available as
a fallback and label it as precomputed.

## 11. Judge-facing explanation

Use this explanation. Do not claim emotion detection, mind-reading, or
guaranteed audience engagement.

> Every second of a video communicates something, but editors often rely
> on manual review and guesswork to decide which moments need
> improvement.
>
> CUTWISE is a video diagnostic workspace that combines shot-level video
> analysis with predicted neural-response modelling.
>
> We use `rea-video` to break a video into shots and Meta FAIR's TRIBE
> v2 to predict fMRI response patterns to the video. We visualize those
> predictions on a three-dimensional cortical surface and synchronize
> them with the video timeline.
>
> Our multimodal analysis then uses the shot evidence and model output
> to suggest specific editing experiments at precise timestamps.
>
> CUTWISE does not read minds, identify an individual viewer's emotions,
> or guarantee audience retention. It gives creators an additional,
> neuroscience-informed way to investigate their editing decisions.

## 12. Definition of done

CUTWISE is not complete because the landing page looks good.

It is complete only when a judge can use a real video or the labelled
sample and: - See genuine shot-analysis output. - See genuine TRIBE v2
prediction output. - See the real prediction values represented on the
cortical mesh. - See a time-series graph derived from those values. -
Move through a synchronized video/brain/graph timeline. - Inspect
evidence behind timestamp-specific editing experiments. - Export a
report with methodology and limitations.

## 13. How you must work and communicate

-   Make decisions instead of repeatedly asking the user to choose
    between ordinary engineering options.
-   Ask a question only when a missing decision genuinely blocks
    implementation.
-   Do not generate a decorative frontend before proving the core model
    workflow.
-   Do not fabricate APIs, model outputs, benchmarks, prices, or test
    results.
-   Do not silently downgrade a required feature. Explain the blocker
    and implement the best honest fallback.
-   Keep dependencies and infrastructure minimal.
-   Use real data in the demo wherever possible.
-   Keep synthetic data confined to development and label it visibly.
-   After each major stage, report: **Implemented**, **Tested**, **Not
    working**, and **Next action**.
-   Include exact commands, changed files, and test results when
    reporting implementation progress.
-   If something has not been tested, say **not tested**.
-   Do not claim production readiness. This is a hackathon research
    prototype unless it has undergone proper validation.

**Start now with Step 1: inspect the existing codebase and verify the
official TRIBE v2 inference workflow. Do not start by designing a
landing page.**
