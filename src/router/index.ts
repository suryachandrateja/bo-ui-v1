import { createRouter, createWebHashHistory, type RouteLocationGeneric } from 'vue-router'

function legacyCatalogRedirect(to: RouteLocationGeneric) {
  const { kind, ...query } = to.query
  const selectedKind = Array.isArray(kind) ? kind[0] : kind
  return selectedKind
    ? { name: 'landscape.kind', params: { kind: String(selectedKind) }, query }
    : { name: 'landscape', query }
}

/**
 * The shell has four stable destinations. Business areas remain deployment
 * data, so a single parameterized landscape route presents any configured
 * model without compiling Product, Offer, or another bank-specific taxonomy
 * into the client.
 */
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      redirect: { name: 'landscape' },
    },
    {
      path: '/landscape',
      name: 'landscape',
      component: () => import('../views/LandscapeView.vue'),
    },
    {
      path: '/landscape/:kind',
      name: 'landscape.kind',
      component: () => import('../views/LandscapeView.vue'),
    },
    {
      path: '/library',
      name: 'library',
      redirect: { name: 'landscape' },
    },
    {
      path: '/library/business-objects',
      name: 'library.objects',
      redirect: legacyCatalogRedirect,
    },
    {
      path: '/library/connections',
      name: 'library.connections',
      component: () => import('../views/library/ConnectionsView.vue'),
    },
    {
      path: '/changes',
      alias: '/library/change-sets',
      name: 'library.change-sets',
      component: () => import('../views/library/ChangeSetsView.vue'),
    },
    {
      path: '/changes/:changeSetId',
      alias: '/library/change-sets/:changeSetId',
      name: 'library.change-sets.detail',
      component: () => import('../views/library/ChangeSetDetailView.vue'),
      props: true,
    },
    {
      path: '/administration',
      alias: '/library/identity',
      name: 'library.identities',
      component: () => import('../views/library/IdentityDirectoryView.vue'),
    },
    {
      path: '/administration/new',
      alias: '/library/identity/new',
      name: 'library.identities.new',
      component: () => import('../views/library/IdentityCreateView.vue'),
    },
    {
      path: '/administration/:identityId',
      alias: '/library/identity/:identityId',
      name: 'library.identities.detail',
      component: () => import('../views/library/IdentityDetailView.vue'),
      props: true,
    },
    { path: '/library/users', redirect: { name: 'library.identities' } },
    { path: '/catalog', redirect: legacyCatalogRedirect },
    {
      path: '/objects/:node',
      alias: ['/library/:node', '/library/business-objects/:node'],
      name: 'object',
      component: () => import('../views/ObjectView.vue'),
      props: true,
      children: [
        {
          path: '',
          name: 'object.index',
          redirect: (to) => ({ name: 'object.overview', params: to.params }),
        },
        {
          path: 'overview',
          name: 'object.overview',
          component: () => import('../views/object/ObjectOverviewTab.vue'),
          props: true,
        },
        {
          path: 'capabilities',
          name: 'object.capabilities',
          component: () => import('../views/object/CapabilitiesTab.vue'),
          props: true,
        },
        {
          path: 'contract',
          name: 'object.contract',
          component: () => import('../views/object/ContractTab.vue'),
          props: true,
        },
        {
          path: 'content',
          name: 'object.content',
          component: () => import('../views/object/ContentTab.vue'),
          props: true,
        },
        {
          path: 'relationships',
          name: 'object.relationships',
          component: () => import('../views/object/RelationshipsTab.vue'),
          props: true,
        },
        {
          path: 'history',
          name: 'object.history',
          component: () => import('../views/object/HistoryTab.vue'),
          props: true,
        },
      ],
    },
    {
      path: '/design',
      alias: '/templates',
      name: 'templates',
      component: () => import('../views/TemplatesHomeView.vue'),
    },
    {
      path: '/design/business-objects',
      alias: '/templates/business-objects',
      name: 'templates.objects',
      component: () => import('../views/settings/TemplatesSettingsView.vue'),
    },
    {
      path: '/design/collections',
      alias: '/templates/collections',
      name: 'templates.collections',
      component: () => import('../views/settings/CollectionsSettingsView.vue'),
    },
    {
      path: '/design/collections/new',
      alias: '/templates/collections/new',
      name: 'templates.collections.new',
      component: () => import('../views/settings/CollectionCreateView.vue'),
    },
    {
      path: '/design/business-objects/new',
      alias: '/templates/business-objects/new',
      name: 'templates.objects.new',
      component: () => import('../views/settings/ObjectTemplateCreateView.vue'),
    },
    {
      path: '/design/connections',
      alias: '/templates/connections',
      name: 'templates.connections',
      component: () => import('../views/settings/ConnectionsSettingsView.vue'),
    },
    {
      path: '/design/connections/new',
      alias: '/templates/connections/new',
      name: 'templates.connections.new',
      component: () => import('../views/settings/ConnectionTemplateCreateView.vue'),
    },
    { path: '/settings', redirect: { name: 'templates' } },
    { path: '/settings/collections', redirect: { name: 'templates.collections' } },
    { path: '/settings/templates', redirect: { name: 'templates.objects' } },
    { path: '/settings/connections', redirect: { name: 'templates.connections' } },
    { path: '/model', redirect: { name: 'templates' } },
    { path: '/:pathMatch(.*)*', redirect: { name: 'landscape' } },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
