# Security boundary

Readstile serves assets on loopback. PDF files are read in the browser and decoded in a dedicated worker with capped input, page count, decoded image size, drawing area, extraction volume and elapsed processing. The app excludes document actions, annotations, embedded scripts, form runtimes and external assets from its workflow. Its content policy restricts script, workers, and connections to the local origin.

The review is an ordinary local download and may include text from a private PDF. Keep it with the original under your usual file controls. The PDF worker provides an execution boundary within the browser, while browser and renderer security also depend on the installed versions. Report issues privately through GitHub when available and use synthetic sample files.
