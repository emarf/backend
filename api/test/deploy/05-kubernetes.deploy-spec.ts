import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { EXERCISE_DIR } from './helpers';

const read = (file: string) =>
  parse(readFileSync(join(EXERCISE_DIR, 'k8s', file), 'utf8'));

type EnvVar = {
  name: string;
  value?: string;
  valueFrom?: { secretKeyRef?: { name: string; key: string } };
};
type Probe = { httpGet?: { path: string; port: number } };
type Container = {
  image: string;
  imagePullPolicy?: string;
  ports: { containerPort: number }[];
  env?: EnvVar[];
  readinessProbe?: Probe;
  livenessProbe?: Probe;
  resources?: {
    requests?: { cpu?: string; memory?: string };
    limits?: { cpu?: string; memory?: string };
  };
};

describe('05 · Kubernetes', () => {
  const deployment = read('deployment.yaml');
  const service = read('service.yaml');
  const pod = deployment.spec.template;
  const container: Container = pod.spec.containers[0];

  it('runs more than one copy, so one pod can die or be replaced with no downtime', () => {
    expect(deployment.spec.replicas).toBeGreaterThanOrEqual(2);
  });

  it('the Service finds the pods: its selector matches their labels', () => {
    for (const [key, value] of Object.entries(service.spec.selector)) {
      expect(pod.metadata.labels[key]).toBe(value);
    }
    expect(container.ports.map((p) => p.containerPort)).toContain(
      service.spec.ports[0].targetPort,
    );
  });

  it('runs a fixed version of the local image, not latest', () => {
    const tag = container.image.split(':')[1];
    expect(tag).toBeDefined();
    expect(tag).not.toBe('latest');
    expect(container.imagePullPolicy).toBe('IfNotPresent');
  });

  it('readiness asks /health/ready, liveness asks /health', () => {
    expect(container.readinessProbe?.httpGet?.path).toBe('/health/ready');
    expect(container.livenessProbe?.httpGet?.path).toBe('/health');
  });

  it('asks for CPU and memory, and has limits', () => {
    expect(container.resources?.requests?.cpu).toBeDefined();
    expect(container.resources?.requests?.memory).toBeDefined();
    expect(container.resources?.limits?.memory).toBeDefined();
  });

  it('reads JWT_SECRET from a Secret, never as a value in the manifest', () => {
    const secret = container.env?.find((e) => e.name === 'JWT_SECRET');
    expect(secret?.value).toBeUndefined();
    expect(secret?.valueFrom?.secretKeyRef?.key).toBe('JWT_SECRET');
  });
});
