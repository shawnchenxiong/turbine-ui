<template>
  <div class="tags-view-container">
    <div class="tags-view-wrapper">
      <router-link
        v-for="tag in visitedViews"
        :key="tag.path"
        :to="{ path: tag.path, query: tag.query as any }"
        class="tags-view-item"
        :class="isActive(tag) ? 'active' : ''"
        @contextmenu.prevent="openMenu(tag, $event)"
      >
        {{ tag.title }}
        <span
          v-if="!isAffix(tag)"
          class="el-icon-close"
          @click.prevent.stop="closeSelectedTag(tag)"
        >
          <el-icon><Close /></el-icon>
        </span>
      </router-link>
    </div>

    <!-- 右键菜单 -->
    <ul
      v-show="visible"
      :style="{ left: left + 'px', top: top + 'px' }"
      class="contextmenu"
    >
      <li @click="refreshSelectedTag(selectedTag)">刷新重载</li>
      <li v-if="!isAffix(selectedTag)" @click="closeSelectedTag(selectedTag)">关闭当前</li>
      <li @click="closeOthersTags">关闭其他</li>
      <li @click="closeAllTags(selectedTag)">关闭所有</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Close } from '@element-plus/icons-vue'
import { useTagsViewStore, type TagView } from '@/stores/tagsView'

const route = useRoute()
const router = useRouter()
const tagsViewStore = useTagsViewStore()

const visible = ref(false)
const top = ref(0)
const left = ref(0)
const selectedTag = ref<TagView | any>({})
const affixTags = ref<TagView[]>([])

const visitedViews = computed(() => tagsViewStore.visitedViews)

watch(
  () => route.path,
  () => {
    addTags()
    moveToCurrentTag()
  }
)

watch(visible, (value) => {
  if (value) {
    document.body.addEventListener('click', closeMenu)
  } else {
    document.body.removeEventListener('click', closeMenu)
  }
})

onMounted(() => {
  initTags()
  addTags()
})

const isActive = (tag: TagView) => {
  return tag.path === route.path
}

const isAffix = (tag: TagView) => {
  return tag.meta && tag.meta.affix
}

const initTags = () => {
  // 按照需求，去掉首页作为常驻标签头
  // affixTags.value = []
}

const addTags = () => {
  const { name } = route
  if (name) {
    tagsViewStore.addView(route as any)
  }
  return false
}

const moveToCurrentTag = () => {
  // 可以实现滚动到当前选中的Tag
}

const refreshSelectedTag = (view: TagView) => {
  tagsViewStore.delCachedView(view).then(() => {
    const { fullPath } = view
    nextTick(() => {
      router.replace({
        path: '/redirect' + fullPath
      }).catch(() => {
        // 如果没有 redirect 路由，就直接强制替换
        router.push({ path: fullPath as string, query: { _t: Date.now() } })
      })
    })
  })
}

const closeSelectedTag = (view: TagView) => {
  tagsViewStore.delView(view).then(({ visitedViews }) => {
    if (isActive(view)) {
      toLastView(visitedViews)
    }
  })
}

const closeOthersTags = () => {
  router.push(selectedTag.value.path)
  tagsViewStore.delOthersViews(selectedTag.value).then(() => {
    moveToCurrentTag()
  })
}

const closeAllTags = (view: TagView) => {
  tagsViewStore.delAllViews().then((res: any) => {
    const { visitedViews } = res
    if (affixTags.value.some(tag => tag.path === view.path)) {
      return
    }
    toLastView(visitedViews)
  })
}

const toLastView = (visitedViews: TagView[]) => {
  const latestView = visitedViews.slice(-1)[0]
  if (latestView) {
    router.push(latestView.fullPath as string)
  } else {
    // 默认跳转
    router.push('/')
  }
}

const openMenu = (tag: TagView, e: MouseEvent) => {
  const menuMinWidth = 105
  const offsetLeft = 0 // container margin
  const offsetWidth = document.body.offsetWidth
  const maxLeft = offsetWidth - menuMinWidth - 15
  const l = e.clientX - offsetLeft + 15

  if (l > maxLeft) {
    left.value = maxLeft
  } else {
    left.value = l
  }

  top.value = e.clientY
  visible.value = true
  selectedTag.value = tag
}

const closeMenu = () => {
  visible.value = false
}
</script>

<style scoped lang="scss">
.tags-view-container {
  height: 53px; /* +19px：与 header-top(62) 合计 115px，使 1920×1080 全屏下组态运行区恰为 1920×965，与 1920×965 画布 1:1 适配 */
  flex: 1;
  width: 0; /* allows flex-1 to shrink properly without overflowing */
  padding: 0 10px;
  display: flex;
  align-items: center;

  .tags-view-wrapper {
    width: 100%;
    white-space: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    display: flex;
    align-items: center;

    /* 隐藏滚动条 */
    &::-webkit-scrollbar {
      display: none;
    }
    
    .tags-view-item {
      display: inline-flex;
      align-items: center;
      position: relative;
      cursor: pointer;
      height: 34px;
      line-height: 34px;
      // tech-blue style matching current header design
      border: 1px solid rgba(0, 162, 255, 0.3);
      color: rgba(255, 255, 255, 0.65);
      background: rgba(0, 162, 255, 0.05);
      padding: 0 8px;
      font-size: 12px;
      margin-left: 5px;
      border-radius: 4px;
      text-decoration: none;
      transition: all 0.3s;

      &:first-of-type {
        margin-left: 10px;
      }
      
      &:hover {
        color: #fff;
        background: rgba(0, 162, 255, 0.15);
        border-color: rgba(0, 162, 255, 0.6);
      }

      &.active {
        // active colors
        background-color: rgba(0, 162, 255, 0.25);
        color: #00eaff;
        border-color: #00a2ff;
      }

      .el-icon-close {
        width: 16px;
        height: 16px;
        border-radius: 50%;
        text-align: center;
        transition: all 0.3s;
        transform-origin: 100% 50%;
        margin-left: 5px;
        display: flex;
        justify-content: center;
        align-items: center;

        &:before {
          transform: scale(0.6);
          display: inline-block;
          vertical-align: -3px;
        }

        &:hover {
          background-color: rgba(255, 0, 0, 0.6);
          color: #fff;
        }
      }
    }
  }

  .contextmenu {
    margin: 0;
    background: rgba(10, 22, 40, 0.95);
    border: 1px solid rgba(0, 162, 255, 0.3);
    z-index: 3000;
    position: fixed;
    list-style-type: none;
    padding: 5px 0;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 400;
    color: rgba(255, 255, 255, 0.85);
    box-shadow: 2px 2px 3px 0 rgba(0, 0, 0, 0.3);

    li {
      margin: 0;
      padding: 7px 16px;
      cursor: pointer;
      transition: all 0.2s;

      &:hover {
        background: rgba(0, 162, 255, 0.3);
        color: #00eaff;
      }
    }
  }
}
</style>
