FROM node:24-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/data \
    && chown -R node:node /app
WORKDIR /app
COPY --chown=node:node package.json server.mjs schema.sql classification.mjs ai.mjs demo-ai.mjs seed_demo.py ./
COPY --chown=node:node fixtures/catchup_dummy_data_v2.zip ./fixtures/catchup_dummy_data_v2.zip
COPY --chown=node:node fixtures/asset59/assets/ ./fixtures/asset59/assets/
USER node
ENV NODE_ENV=production DEMO_PUBLIC=1 DATA_DIR=/app/data/demo DEMO_SCENARIO=camera DEMO_AI_MODE=mock
CMD ["node", "server.mjs"]
