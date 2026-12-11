# One-off runner for deepen.js, built from the repository root:
#   docker build -f academy/course-deepening/Dockerfile .
# It needs only this folder and the Academy data files. Keys come from the
# environment at run time; nothing secret is baked into the image.
FROM node:22-slim
WORKDIR /app/academy/course-deepening
COPY academy/course-deepening/package.json academy/course-deepening/package-lock.json ./
RUN npm ci --omit=dev
COPY academy/course-deepening/ ./
COPY academy/web/src/data/ /app/academy/web/src/data/
CMD ["node", "deepen.js", "--course", "phil-702", "--session", "1", "--emit"]
