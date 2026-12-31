import { describe, it, expect } from 'vitest';
import {
  normalizeSkill,
  normalizeSkillSet,
  keywordRecall,
  diffSkills,
  hybridScore,
} from '../lib/atsScoring';

// ── normalizeSkill ──────────────────────────────────────────────

describe('normalizeSkill', () => {
  it('lowercases and trims', () => {
    expect(normalizeSkill('  React  ')).toBe('react');
  });

  it('strips trailing punctuation', () => {
    expect(normalizeSkill('Python.')).toBe('python');
    expect(normalizeSkill('SQL;')).toBe('sql');
  });

  it('maps known synonyms to canonical form', () => {
    expect(normalizeSkill('js')).toBe('javascript');
    expect(normalizeSkill('JS')).toBe('javascript');
    expect(normalizeSkill('ts')).toBe('typescript');
    expect(normalizeSkill('py')).toBe('python');
    expect(normalizeSkill('reactjs')).toBe('react');
    expect(normalizeSkill('react.js')).toBe('react');
    expect(normalizeSkill('nodejs')).toBe('node.js');
    expect(normalizeSkill('node')).toBe('node.js');
    expect(normalizeSkill('postgres')).toBe('postgresql');
    expect(normalizeSkill('mongo')).toBe('mongodb');
    expect(normalizeSkill('k8s')).toBe('kubernetes');
    expect(normalizeSkill('amazon web services')).toBe('aws');
    expect(normalizeSkill('google cloud platform')).toBe('gcp');
    expect(normalizeSkill('tailwindcss')).toBe('tailwind');
    expect(normalizeSkill('tailwind css')).toBe('tailwind');
    expect(normalizeSkill('ci/cd')).toBe('cicd');
    expect(normalizeSkill('dsa')).toBe('data structures and algorithms');
    expect(normalizeSkill('html5')).toBe('html');
    expect(normalizeSkill('css3')).toBe('css');
    expect(normalizeSkill('rest')).toBe('rest api');
    expect(normalizeSkill('restful api')).toBe('rest api');
    expect(normalizeSkill('sklearn')).toBe('scikit-learn');
    expect(normalizeSkill('tf')).toBe('tensorflow');
    expect(normalizeSkill('ml')).toBe('machine learning');
    expect(normalizeSkill('dl')).toBe('deep learning');
    expect(normalizeSkill('nlp')).toBe('natural language processing');
    expect(normalizeSkill('oop')).toBe('object-oriented programming');
  });

  it('returns the skill unchanged if no synonym exists', () => {
    expect(normalizeSkill('docker')).toBe('docker');
    expect(normalizeSkill('figma')).toBe('figma');
  });

  it('handles null/undefined/empty gracefully', () => {
    expect(normalizeSkill(null)).toBe('');
    expect(normalizeSkill(undefined)).toBe('');
    expect(normalizeSkill('')).toBe('');
  });
});

// ── normalizeSkillSet ───────────────────────────────────────────

describe('normalizeSkillSet', () => {
  it('deduplicates after normalization', () => {
    const set = normalizeSkillSet(['js', 'javascript', 'JavaScript']);
    expect(set.size).toBe(1);
    expect(set.has('javascript')).toBe(true);
  });

  it('handles empty input', () => {
    expect(normalizeSkillSet([]).size).toBe(0);
    expect(normalizeSkillSet(null).size).toBe(0);
    expect(normalizeSkillSet(undefined).size).toBe(0);
  });
});

// ── keywordRecall ───────────────────────────────────────────────

describe('keywordRecall', () => {
  it('returns 1 when all required skills are present', () => {
    expect(keywordRecall(['python', 'react'], ['python', 'react', 'docker'])).toBe(1);
  });

  it('returns 0 when no required skills are present', () => {
    expect(keywordRecall(['python', 'react'], ['java', 'angular'])).toBe(0);
  });

  it('computes fractional recall correctly', () => {
    expect(keywordRecall(['python', 'react', 'docker'], ['python'])).toBeCloseTo(1 / 3);
  });

  it('returns 1 for empty required skills (no constraints)', () => {
    expect(keywordRecall([], ['python'])).toBe(1);
  });

  it('normalizes synonyms across sets', () => {
    // "js" on resume should match "javascript" in required.
    expect(keywordRecall(['javascript'], ['js'])).toBe(1);
    // "postgres" on resume should match "postgresql" in required.
    expect(keywordRecall(['postgresql'], ['postgres'])).toBe(1);
  });
});

// ── diffSkills ──────────────────────────────────────────────────

describe('diffSkills', () => {
  it('returns matched and missing after normalization', () => {
    const result = diffSkills(
      ['javascript', 'react', 'docker'],
      ['js', 'react']
    );
    expect(result.matched).toContain('javascript');
    expect(result.matched).toContain('react');
    expect(result.missing).toContain('docker');
    expect(result.matched.length).toBe(2);
    expect(result.missing.length).toBe(1);
  });

  it('handles empty arrays', () => {
    expect(diffSkills([], ['python'])).toEqual({ matched: [], missing: [] });
    expect(diffSkills(['python'], [])).toEqual({ matched: [], missing: ['python'] });
  });
});

// ── hybridScore ─────────────────────────────────────────────────

describe('hybridScore', () => {
  it('blends 70% LLM + 30% recall correctly', () => {
    // llm = 80, recall = 1.0 → 0.7*80 + 0.3*100 = 56 + 30 = 86
    expect(hybridScore(80, 1.0)).toBe(86);
  });

  it('handles zero recall', () => {
    // llm = 100, recall = 0 → 0.7*100 + 0 = 70
    expect(hybridScore(100, 0)).toBe(70);
  });

  it('handles zero LLM', () => {
    // llm = 0, recall = 1.0 → 0 + 30 = 30
    expect(hybridScore(0, 1.0)).toBe(30);
  });

  it('rounds to nearest integer', () => {
    // llm = 75, recall = 0.5 → 0.7*75 + 0.3*50 = 52.5 + 15 = 67.5 → 68
    expect(hybridScore(75, 0.5)).toBe(68);
  });

  it('clamps LLM score to 0–100', () => {
    expect(hybridScore(150, 0.5)).toBe(85); // clamped to 100: 70 + 15
    expect(hybridScore(-10, 0.5)).toBe(15); // clamped to 0: 0 + 15
  });

  it('clamps recall to 0–1', () => {
    expect(hybridScore(50, 2.0)).toBe(65); // recall clamped to 1: 35 + 30
    expect(hybridScore(50, -0.5)).toBe(35); // recall clamped to 0: 35 + 0
  });

  it('handles NaN/undefined inputs', () => {
    expect(hybridScore(NaN, 0.5)).toBe(15); // llm → 0
    expect(hybridScore(50, NaN)).toBe(35); // recall → 0
    expect(hybridScore(undefined, undefined)).toBe(0);
  });
});
