# Builds the urban graph (libs/osm-graph) and the console (apps/console), then runs services/sim
# with both. Each part is built in its own stage, the same way they are kept apart in the repo.

FROM node:22-slim AS graph
WORKDIR /build/osm-graph
COPY libs/osm-graph/package.json libs/osm-graph/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY libs/osm-graph/tsconfig.json libs/osm-graph/tsconfig.build.json ./
COPY libs/osm-graph/src ./src
COPY libs/osm-graph/fixtures ./fixtures
RUN npm run build && node dist/cli.js build fixtures/corridor.osm --out /build/corridor.graph.json

FROM node:22-slim AS console
WORKDIR /build/console
COPY apps/console/package.json apps/console/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY apps/console/angular.json apps/console/tsconfig.json apps/console/tsconfig.app.json ./
COPY apps/console/src ./src
COPY apps/console/public ./public
RUN npm run build

FROM node:22-slim AS sim
WORKDIR /build/services/sim
COPY libs/osm-graph/package.json /build/libs/osm-graph/package.json
COPY --from=graph /build/osm-graph/dist /build/libs/osm-graph/dist
COPY services/sim/package.json services/sim/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY services/sim/tsconfig.json services/sim/tsconfig.build.json ./
COPY services/sim/src ./src
RUN npm run build

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=sim /build/services/sim/dist ./dist
COPY --from=graph /build/osm-graph/package.json ./node_modules/@scs/osm-graph/package.json
COPY --from=graph /build/osm-graph/dist ./node_modules/@scs/osm-graph/dist
COPY --from=console /build/console/dist/console/browser ./console
COPY services/sim/package.json ./
COPY --from=graph /build/corridor.graph.json ./data/corridor.graph.json
USER node
EXPOSE 8080
CMD ["sh", "-c", "exec node --experimental-sqlite --disable-warning=ExperimentalWarning dist/cli.js demo --graph data/corridor.graph.json --static console --host 0.0.0.0 --port 8080 --seed ${SIM_SEED:-42}"]
