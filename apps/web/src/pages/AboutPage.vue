<template>
  <div class="page">
    <div class="container about">
      <PageHeader title="关于" />

      <section class="about-intro" aria-labelledby="about-me">
        <span class="about-intro__avatar">
          <img :src="avatar" alt="Jwz 的头像" width="112" height="112" />
        </span>
        <div class="about-intro__text">
          <h2 id="about-me" class="about-heading">你好，我是 Jwz</h2>
          <p>
            一名在校大学生，对编程和各种新技术充满好奇，平时喜欢折腾点小东西。学到新知识时，我会把过程整理成笔记；遇到想不明白的事，也会写成随笔，慢慢把思路理清楚。
          </p>
          <p>我相信持续学习和记录是成长最可靠的方式，希望这个博客能见证自己一点一点的进步。</p>
        </div>
      </section>

      <section class="about-section" aria-labelledby="about-contact">
        <h2 id="about-contact" class="about-heading">找到我</h2>
        <SocialLinks variant="buttons" with-rss />
      </section>
    </div>
  </div>
</template>

<script setup>
import PageHeader from '../components/PageHeader.vue'
import SocialLinks from '../components/SocialLinks.vue'
import { site } from '../config/site.js'
import { assetUrl } from '../utils/assets.js'

const avatar = assetUrl(site.avatar)
</script>

<style scoped>
.about {
  max-width: 760px;
}

.about-heading {
  margin-bottom: 14px;
  font-size: 1.3rem;
}

.about-intro {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 32px;
  align-items: start;
}

/* 头像外圈一道金色渐变环 */
.about-intro__avatar {
  position: relative;
  display: block;
  width: 112px;
  height: 112px;
  padding: 3px;
  border-radius: 50%;
}

.about-intro__avatar::before {
  position: absolute;
  inset: 0;
  content: '';
  background: conic-gradient(from 0deg, var(--accent), transparent 30%, var(--accent-cool) 55%, transparent 80%, var(--accent));
  border-radius: 50%;
}

.about-intro__avatar img {
  position: relative;
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: var(--bg-primary);
  border: 3px solid var(--bg-primary);
  border-radius: 50%;
}

.about-intro__text p {
  font-size: 1rem;
  line-height: 1.95;
  color: var(--text-body);
}

.about-intro__text p:last-child {
  margin-bottom: 0;
}

.about-section {
  margin-top: 48px;
  padding-top: 32px;
  border-top: 1px solid var(--border-subtle);
}

@media (width <= 640px) {
  .about-intro {
    grid-template-columns: 1fr;
    gap: 20px;
  }

  .about-intro__avatar {
    width: 84px;
    height: 84px;
  }

  .about-section {
    margin-top: 40px;
  }
}
</style>
