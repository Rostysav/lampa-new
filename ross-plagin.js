(function () {
  'use strict';

  (function () {
    'use strict';

    // Change this URL to your Lampac server. Storage key korin_cinema_server overrides it.
    var LAMPAC_SERVER = "http://88.218.62.180:9118";
    var RESET_ONLINE_CHOICE_ON_NEW_APP = false;
    function normalizeServerUrl(url) {
      return String(url || "").replace(/^\s+|\s+$/g, "").replace(/\/+$/, "");
    }
    function resolveLampacServer() {
      var stored = "";
      try {
        stored = Lampa.Storage.get("korin_cinema_server", "") || "";
      } catch (_0xerr) {}
      var server = normalizeServerUrl(stored) || normalizeServerUrl(LAMPAC_SERVER);
      try {
        if (typeof location !== "undefined" && location.protocol === "https:" && /^http:\/\//i.test(server)) {
          console.warn("Korin Cinema: HTTP Lampac URL on an HTTPS page can be blocked by mixed-content rules:", server);
          if (Lampa.Noty && Lampa.Noty.show) {
            Lampa.Noty.show("Korin Cinema: HTTP-сервер на HTTPS-сторінці може бути заблокований");
          }
        }
      } catch (_0xmixed_err) {}
      return server;
    }
    var lampacServer = resolveLampacServer();
    var lampacConfig = {
      api: "lampac",
      localhost: lampacServer + "/",
      apn: ""
    };
    try {
      window.KORIN_CINEMA_SERVER = lampacServer;
    } catch (_0xexpose_err) {}
    var hiddenBalancers = [];
    function normalizeBalancerId(value) {
      var rawId = value;
      if (value && typeof value === "object") {
        rawId = value.balanser || (value.name ? String(value.name).split(" ")[0] : "");
      }
      return String(rawId || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
    }
    function isHiddenBalancer(item) {
      var balancerId = normalizeBalancerId(item);
      if (!balancerId) {
        return false;
      }
      return hiddenBalancers.some(function (hiddenId) {
        return balancerId === hiddenId || balancerId.indexOf(hiddenId + "-") === 0 || balancerId.indexOf(hiddenId + "_") === 0 || balancerId.indexOf("lme" + hiddenId) === 0 || balancerId.indexOf(hiddenId) === 0;
      });
    }
    function filterHiddenBalancers(list) {
      if (!list || typeof list.filter !== "function") {
        return list;
      }
      return list.filter(function (entry) {
        return !isHiddenBalancer(entry);
      });
    }
    var searchableBalancers;
    var lampacUid = Lampa.Storage.get("lampac_unic_id", "");
    if (!lampacUid) {
      lampacUid = Lampa.Utils.uid(8).toLowerCase();
      Lampa.Storage.set("lampac_unic_id", lampacUid);
    }
    function getAndroidApkVersion() {
      if (Lampa.Platform.is("android")) {
        try {
          var versionParts = AndroidJS.appVersion().split("-");
          return parseInt(versionParts.pop());
        } catch (apkVersionError) {
          return 0;
        }
      } else {
        return 0;
      }
    }
    var rchHostKey = lampacServer.replace("http://", "").replace("https://", "");
    if (!window.rch_nws || !window.rch_nws[rchHostKey]) {
      if (!window.rch_nws) {
        window.rch_nws = {};
      }
      window.rch_nws[rchHostKey] = {
        type: Lampa.Platform.is("android") ? "apk" : Lampa.Platform.is("tizen") ? "cors" : undefined,
        startTypeInvoke: false,
        rchRegistry: false,
        apkVersion: getAndroidApkVersion()
      };
    }
    window.rch_nws[rchHostKey].typeInvoke = function typeInvoke(serverUrl, done) {
      if (!window.rch_nws[rchHostKey].startTypeInvoke) {
        window.rch_nws[rchHostKey].startTypeInvoke = true;
        var finishTypeInvoke = function finishTypeInvokeFn(corsAvailable) {
          window.rch_nws[rchHostKey].type = Lampa.Platform.is("android") ? "apk" : corsAvailable ? "cors" : "web";
          done();
        };
        if (Lampa.Platform.is("android") || Lampa.Platform.is("tizen")) {
          finishTypeInvoke(true);
        } else {
          var corsRequest = new Lampa.Reguest();
          corsRequest.silent(lampacServer.indexOf(location.host) >= 0 ? "https://github.com/" : serverUrl + "/cors/check", function () {
            finishTypeInvoke(true);
          }, function () {
            finishTypeInvoke(false);
          }, false, {
            dataType: "text"
          });
        }
      } else {
        done();
      }
    };
    window.rch_nws[rchHostKey].Registry = function registry(client, onReady) {
      window.rch_nws[rchHostKey].typeInvoke(lampacServer, function () {
        client.invoke("RchRegistry", {
          host: location.host,
          rchtype: Lampa.Platform.is("android") ? "apk" : Lampa.Platform.is("tizen") ? "cors" : window.rch_nws[rchHostKey].type || "web",
          apkVersion: Lampa.Platform.is("android") ? window.rch_nws[rchHostKey].apkVersion || 0 : 0,
          player: Lampa.Storage.field("player")
        });
        if (window.rch_nws[rchHostKey].rchRegistry) {
          return;
        }
        window.rch_nws[rchHostKey].rchRegistry = true;
        var registryReady = false;
        client.on("RchRegistry", function (regA, regB, regC) {
          if (onReady && !registryReady) {
            registryReady = true;
            onReady();
          }
        });
        client.on("RchClient", function (requestId, command, payload, headers, returnHeaders) {
          var rchRequest = new Lampa.Reguest();
          function postRchResult(resultPath, resultBody) {
            $.ajax({
              url: lampacServer + "/rch/" + resultPath + "?id=" + requestId,
              type: "POST",
              data: resultBody,
              async: true,
              cache: false,
              contentType: false,
              processData: false,
              success: function (ajaxSuccess) {},
              error: function () {
                client.invoke("RchResult", requestId, "");
              }
            });
          }
          function sendRchResult(resultData) {
            if (Lampa.Arrays.isObject(resultData) || Lampa.Arrays.isArray(resultData)) {
              resultData = JSON.stringify(resultData);
            }
            if (typeof CompressionStream !== "undefined" && resultData && resultData.length > 1000) {
              var gzipStream = new CompressionStream("gzip");
              var textEncoder = new TextEncoder();
              var readable = new ReadableStream({
                start: function (controller) {
                  controller.enqueue(textEncoder.encode(resultData));
                  controller.close();
                }
              });
              var compressed = readable.pipeThrough(gzipStream);
              new Response(compressed).arrayBuffer().then(function (buffer) {
                var bytes = new Uint8Array(buffer);
                if (bytes.length > resultData.length) {
                  postRchResult("result", resultData);
                } else {
                  postRchResult("gzresult", bytes);
                }
              }).catch(function () {
                postRchResult("result", resultData);
              });
            } else {
              postRchResult("result", resultData);
            }
          }
          if (command == "eval" || command == "evalrun") {
            console.log("RCH", "blocked remote code execution", command);
            if (command == "eval") {
              sendRchResult("");
            }
          } else if (command == "ping") {
            sendRchResult("pong");
          } else {
            console.log("RCH", command);
            rchRequest.native(command, sendRchResult, function (requestError) {
              console.log("RCH", "result empty, " + requestError.status);
              sendRchResult("");
            }, payload, {
              dataType: "text",
              timeout: 8000,
              headers: headers,
              returnHeaders: returnHeaders
            });
          }
        });
        client.on("Connected", function (connectionId) {
          console.log("RCH", "ConnectionId: " + connectionId);
          window.rch_nws[rchHostKey].connectionId = connectionId;
        });
        client.on("Closed", function () {
          console.log("RCH", "Connection closed");
        });
        client.on("Error", function (socketError) {
          console.log("RCH", "error:", socketError);
        });
      });
    };
    window.rch_nws[rchHostKey].typeInvoke(lampacServer, function () {});
    function connectNwsClient(rchInfo, onConnected) {
      if (!window.nwsClient) {
        window.nwsClient = {};
      }
      var existingClient = window.nwsClient[rchHostKey];
      if (existingClient && existingClient.connectionId != null) {
        onConnected();
      } else if (existingClient) {
        console.log("RCH", "Reconnecting...");
        existingClient.reconnect(function () {
          onConnected();
        });
      } else {
        window.nwsClient[rchHostKey] = new NativeWsClient(rchInfo.nws, {
          autoReconnect: true
        });
        window.nwsClient[rchHostKey].on("Connected", function (connectedId) {
          window.rch_nws[rchHostKey].Registry(window.nwsClient[rchHostKey], function () {
            onConnected();
          });
        });
        window.nwsClient[rchHostKey].connect();
      }
    }
    function ensureRchClient(rchPayload, rchCallback) {
      if (typeof NativeWsClient == "undefined") {
        Lampa.Utils.putScript([lampacServer + "/js/nws-client-es5.js?v21042026"], function () {}, false, function () {
          connectNwsClient(rchPayload, rchCallback);
        }, true);
      } else {
        connectNwsClient(rchPayload, rchCallback);
      }
    }
    function withLampacParams(url) {
      url = url + "";
      if (url.indexOf("account_email=") == -1) {
        var accountEmail = Lampa.Storage.get("account_email");
        if (accountEmail) {
          url = Lampa.Utils.addUrlComponent(url, "account_email=" + encodeURIComponent(accountEmail));
        }
      }
      if (url.indexOf("uid=") == -1) {
        var storedUid = Lampa.Storage.get("lampac_unic_id", "");
        if (storedUid) {
          url = Lampa.Utils.addUrlComponent(url, "uid=" + encodeURIComponent(storedUid));
        }
      }
      if (url.indexOf("token=") == -1) {
        var tokenValue = "";
        if (tokenValue != "") {
          url = Lampa.Utils.addUrlComponent(url, "token=");
        }
      }
      if (url.indexOf("nws_id=") == -1) {
        var nwsId = Lampa.Storage.get("lampac_nws_id", "");
        if (nwsId) {
          url = Lampa.Utils.addUrlComponent(url, "nws_id=" + encodeURIComponent(nwsId));
        }
      }
      return url;
    }
    function lampacHeaders() {
      var kitKey = Lampa.Storage.get("kit_aesgcmkey", "");
      if (kitKey) {
        return {
          "X-Kit-AesGcm": Lampa.Storage.get("kit_aesgcmkey", "")
        };
      }
      return {};
    }
    function padNumber(num) {
      return (num < 10 ? "0" : "") + num;
    }
    var RequestClass = Lampa.Reguest;
    function KorinCinemaComponent(object) {
      var network = new RequestClass();
      var scroll = new Lampa.Scroll({
        mask: true,
        over: true
      });
      var explorer = new Lampa.Explorer(object);
      var filterPanel = new Lampa.Filter(object);
      var balancers = {};
      var focusedItem;
      var activeBalancerUrl;
      var activeBalancer;
      var initialized;
      var switchTimer;
      var imageNodes = [];
      var requestBurst = 0;
      var requestCooldownTimer;
      var lifePollCount = 0;
      var lifePollTimer;
      var connectWatchTimer;
      var balancerKeys = {};
      var filterLabels = {
        season: Lampa.Lang.translate("torrent_serial_season"),
        voice: Lampa.Lang.translate("torrent_parser_voice"),
        source: Lampa.Lang.translate("settings_rest_source")
      };
      var filterData = {
        season: [],
        voice: []
      };
      if (searchableBalancers == undefined) {
        network.timeout(5000);
        network.silent(withLampacParams(lampacServer + "/lite/withsearch"), function (withSearchList) {
          searchableBalancers = filterHiddenBalancers(withSearchList);
        }, function () {
          searchableBalancers = [];
        });
      }
      function balancerKeyFromItem(sourceItem) {
        var itemBalanser = sourceItem.balanser;
        var itemName = sourceItem.name.split(" ")[0];
        return (itemBalanser || itemName).toLowerCase();
      }
      function saveClarification(query) {
        var movieHash = Lampa.Utils.hash(object.movie.number_of_seasons ? object.movie.original_name : object.movie.original_title);
        var clarificationMap = Lampa.Storage.get("clarification_search", "{}");
        clarificationMap[movieHash] = query;
        Lampa.Storage.set("clarification_search", clarificationMap);
      }
      function clearClarification() {
        var clearHash = Lampa.Utils.hash(object.movie.number_of_seasons ? object.movie.original_name : object.movie.original_title);
        var clearMap = Lampa.Storage.get("clarification_search", "{}");
        delete clearMap[clearHash];
        Lampa.Storage.set("clarification_search", clearMap);
      }
      function readClarification() {
        var readHash = Lampa.Utils.hash(object.movie.number_of_seasons ? object.movie.original_name : object.movie.original_title);
        var readMap = Lampa.Storage.get("clarification_search", "{}");
        return readMap[readHash];
      }
      this.initialize = function () {
        var self = this;
        this.loading(true);
        filterPanel.onSearch = function (searchQuery) {
          saveClarification(searchQuery);
          Lampa.Activity.replace({
            search: searchQuery,
            clarification: true,
            similar: true
          });
        };
        filterPanel.onBack = function () {
          self.start();
        };
        filterPanel.render().find(".selector").on("hover:enter", function () {
          clearInterval(switchTimer);
        });
        filterPanel.render().find(".filter--search").appendTo(filterPanel.render().find(".torrent-filter"));
        filterPanel.onSelect = function (selectType, selectedItem, selectMeta) {
          if (selectType == "filter") {
            if (selectedItem.reset) {
              clearClarification();
              self.replaceChoice({
                season: 0,
                voice: 0,
                voice_url: "",
                voice_name: ""
              });
              setTimeout(function () {
                Lampa.Select.close();
                Lampa.Activity.replace({
                  clarification: 0,
                  similar: 0
                });
              }, 10);
            } else {
              var choiceUrl = filterData[selectedItem.stype][selectMeta.index].url;
              var choiceState = self.getChoice();
              if (selectedItem.stype == "voice") {
                choiceState.voice_name = filterData.voice[selectMeta.index].title;
                choiceState.voice_url = choiceUrl;
              }
              choiceState[selectedItem.stype] = selectMeta.index;
              self.saveChoice(choiceState);
              self.reset();
              self.request(choiceUrl);
              setTimeout(Lampa.Select.close, 10);
            }
          } else if (selectType == "sort") {
            Lampa.Select.close();
            object.lampac_custom_select = selectedItem.source;
            self.changeBalanser(selectedItem.source);
          }
        };
        if (filterPanel.addButtonBack) {
          filterPanel.addButtonBack();
        }
        filterPanel.render().find(".filter--sort span").text(Lampa.Lang.translate("lampac_balanser"));
        scroll.body().addClass("torrent-list");
        explorer.appendFiles(scroll.render());
        explorer.appendHead(filterPanel.render());
        scroll.minus(explorer.render().find(".explorer__files-head"));
        scroll.body().append(Lampa.Template.get("lampac_content_loading"));
        Lampa.Controller.enable("content");
        this.loading(false);
        if (object.balanser) {
          explorer.render().find(".filter--search").remove();
          balancers = {};
          balancers[object.balanser] = {
            name: object.balanser
          };
          activeBalancer = object.balanser;
          balancerKeys = [];
          return network.native(withLampacParams(object.url.replace("rjson=", "nojson=")), this.parse.bind(this), function () {
            explorer.render().find(".torrent-filter").remove();
            self.empty();
          }, false, {
            dataType: "text",
            headers: lampacHeaders()
          });
        }
        clearTimeout(connectWatchTimer);
        connectWatchTimer = setTimeout(function () {
          if (!activeBalancer) {
            try {
              network.clear();
              clearTimeout(lifePollTimer);
              clearInterval(switchTimer);
              self.loading(false);
              self.noConnectToServer();
            } catch (_0xwatch_err) {
              try {
                self.loading(false);
                self.empty();
              } catch (_0xwatch_err2) {}
            }
          }
        }, 20000);
        this.externalids().then(function () {
          return self.createSource();
        }).then(function (sourceResult) {
          clearTimeout(connectWatchTimer);
          if (!(searchableBalancers || []).find(function (searchKey) {
            return activeBalancer && activeBalancer.slice(0, searchKey.length) == searchKey;
          })) {
            filterPanel.render().find(".filter--search").addClass("hide");
          }
          self.search();
        }).catch(function (connectError) {
          clearTimeout(connectWatchTimer);
          clearTimeout(lifePollTimer);
          clearInterval(switchTimer);
          try {
            network.clear();
          } catch (_0xclear_err) {}
          try {
            self.loading(false);
            self.noConnectToServer(connectError);
          } catch (_0xconn_err) {
            try {
              self.loading(false);
              self.empty();
            } catch (_0xempty_err) {}
          }
        });
      };
      this.rch = function (rchData, rchDone) {
        var rchSelf = this;
        ensureRchClient(rchData, function () {
          if (!rchDone) {
            rchSelf.find();
          } else {
            rchDone();
          }
        });
      };
      this.externalids = function () {
        return new Promise(function (resolveIds, rejectIds) {
          if (!object.movie.imdb_id || !object.movie.kinopoisk_id) {
            var idParams = [];
            idParams.push("id=" + encodeURIComponent(object.movie.id));
            idParams.push("serial=" + (object.movie.name ? 1 : 0));
            if (object.movie.imdb_id) {
              idParams.push("imdb_id=" + (object.movie.imdb_id || ""));
            }
            if (object.movie.kinopoisk_id) {
              idParams.push("kinopoisk_id=" + (object.movie.kinopoisk_id || ""));
            }
            var idsUrl = lampacConfig.localhost + "externalids?" + idParams.join("&");
            network.timeout(5000);
            network.silent(withLampacParams(idsUrl), function (idsJson) {
              for (var idKey in idsJson) {
                object.movie[idKey] = idsJson[idKey];
              }
              resolveIds();
            }, function () {
              resolveIds();
            }, false, {
              headers: lampacHeaders()
            });
          } else {
            resolveIds();
          }
        });
      };
      this.updateBalanser = function (balanserName) {
        var lastBalanserMap = Lampa.Storage.cache("online_last_balanser", 3000, {});
        lastBalanserMap[object.movie.id] = balanserName;
        Lampa.Storage.set("online_last_balanser", lastBalanserMap);
      };
      this.changeBalanser = function (nextBalanser) {
        this.updateBalanser(nextBalanser);
        Lampa.Storage.set("online_balanser", nextBalanser);
        var nextChoice = this.getChoice(nextBalanser);
        var currentChoice = this.getChoice();
        if (currentChoice.voice_name) {
          nextChoice.voice_name = currentChoice.voice_name;
        }
        this.saveChoice(nextChoice, nextBalanser);
        Lampa.Activity.replace();
      };
      this.requestParams = function (baseUrl) {
        var params = [];
        var movieSource = object.movie.source || "tmdb";
        params.push("id=" + encodeURIComponent(object.movie.id));
        if (object.movie.imdb_id) {
          params.push("imdb_id=" + (object.movie.imdb_id || ""));
        }
        if (object.movie.kinopoisk_id) {
          params.push("kinopoisk_id=" + (object.movie.kinopoisk_id || ""));
        }
        if (object.movie.tmdb_id) {
          params.push("tmdb_id=" + (object.movie.tmdb_id || ""));
        }
        if (object.movie.keywords && object.movie.keywords.results) {
          for (var keywordIndex = 0, keywords = object.movie.keywords.results; keywordIndex < keywords.length; keywordIndex++) {
            if (keywords[keywordIndex].name == "anime") {
              params.push("anime=1");
              break;
            }
          }
        }
        params.push("title=" + encodeURIComponent(object.clarification ? object.search : object.movie.title || object.movie.name));
        params.push("original_title=" + encodeURIComponent(object.movie.original_title || object.movie.original_name));
        params.push("serial=" + (object.movie.name ? 1 : 0));
        params.push("original_language=" + (object.movie.original_language || ""));
        params.push("year=" + ((object.movie.release_date || object.movie.first_air_date || "0000") + "").slice(0, 4));
        params.push("source=" + movieSource);
        params.push("clarification=" + (object.clarification ? 1 : 0));
        params.push("similar=" + (object.similar ? true : false));
        params.push("rchtype=" + ((window.rch_nws && window.rch_nws[rchHostKey] ? window.rch_nws[rchHostKey].type : window.rch && window.rch[rchHostKey] ? window.rch[rchHostKey].type : "") || ""));
        if (Lampa.Storage.get("account_email", "")) {
          params.push("cub_id=" + Lampa.Utils.hash(Lampa.Storage.get("account_email", "")));
        }
        return baseUrl + (baseUrl.indexOf("?") >= 0 ? "&" : "?") + params.join("&");
      };
      this.getLastChoiceBalanser = function () {
        var storedLastBalanser = Lampa.Storage.cache("online_last_balanser", 3000, {});
        if (storedLastBalanser[object.movie.id]) {
          return storedLastBalanser[object.movie.id];
        } else {
          return Lampa.Storage.get("online_balanser", balancerKeys.length ? balancerKeys[0] : "");
        }
      };
      this.startSource = function (sources) {
        return new Promise(function (resolveSources, rejectSources) {
          filterHiddenBalancers(sources).forEach(function (sourceEntry) {
            var sourceKey = balancerKeyFromItem(sourceEntry);
            if (isHiddenBalancer(sourceKey)) {
              return;
            }
            balancers[sourceKey] = {
              url: sourceEntry.url,
              name: sourceEntry.name,
              show: true
            };
          });
          balancerKeys = Lampa.Arrays.getKeys(balancers);
          if (balancerKeys.length) {
            var lastChoiceMap = Lampa.Storage.cache("online_last_balanser", 3000, {});
            if (lastChoiceMap[object.movie.id]) {
              activeBalancer = lastChoiceMap[object.movie.id];
            } else {
              activeBalancer = Lampa.Storage.get("online_balanser", balancerKeys[0]);
            }
            if (!balancers[activeBalancer]) {
              activeBalancer = balancerKeys[0];
            }
            if (!balancers[activeBalancer].show && !object.lampac_custom_select) {
              activeBalancer = balancerKeys[0];
            }
            activeBalancerUrl = balancers[activeBalancer].url;
            Lampa.Storage.set("active_balanser", activeBalancer);
            resolveSources(sources);
          } else {
            rejectSources();
          }
        });
      };
      this.lifeSource = function () {
        var lifeSelf = this;
        return new Promise(function (resolveLife, rejectLife) {
          var lifeUrl = lifeSelf.requestParams(lampacConfig.localhost + "lifeevents?memkey=" + (lifeSelf.memkey || ""));
          var lifeResolved = false;
          var applyLifeSources = function applyLifeSourcesFn(lifeJson, forceFinish) {
            if (lifeJson.accsdb) {
              return rejectLife(lifeJson);
            }
            var preferredBalanser = lifeSelf.getLastChoiceBalanser();
            var onlineList = filterHiddenBalancers(lifeJson.online || []);
            if (!lifeResolved) {
              var preferredMatches = onlineList.filter(function (onlineItem) {
                if (forceFinish) {
                  return true;
                } else {
                  return onlineItem.name.toLowerCase() == preferredBalanser;
                }
              });
              if (preferredMatches.length) {
                lifeResolved = true;
                resolveLife(onlineList.filter(function () {
                  return true;
                }));
              } else if (forceFinish) {
                rejectLife();
              }
            }
          };
          var pollLife = function pollLifeFn(pollArg) {
            network.timeout(3000);
            clearTimeout(lifePollTimer);
            network.silent(withLampacParams(lifeUrl), function (lifeResponse) {
              lifePollCount++;
              balancerKeys = [];
              balancers = {};
              filterHiddenBalancers(lifeResponse.online || []).forEach(function (lifeItem) {
                var lifeKey = balancerKeyFromItem(lifeItem);
                if (isHiddenBalancer(lifeKey)) {
                  return;
                }
                balancers[lifeKey] = {
                  url: lifeItem.url,
                  name: lifeItem.name,
                  show: true
                };
              });
              balancerKeys = Lampa.Arrays.getKeys(balancers);
              filterPanel.set("sort", balancerKeys.map(function (sortKey) {
                return {
                  title: balancers[sortKey].name,
                  source: sortKey,
                  selected: sortKey == activeBalancer,
                  ghost: false
                };
              }));
              filterPanel.chosen("sort", [balancers[activeBalancer] ? balancers[activeBalancer].name : activeBalancer]);
              applyLifeSources(lifeResponse);
              var lastBalanser = lifeSelf.getLastChoiceBalanser();
              if (lifePollCount > 4 || lifeResponse.ready) {
                clearTimeout(lifePollTimer);
                filterPanel.render().find(".lampac-balanser-loader").remove();
                applyLifeSources(lifeResponse, true);
              } else if (!lifeResolved && balancers[lastBalanser] && balancers[lastBalanser].show) {
                applyLifeSources(lifeResponse, true);
                lifePollTimer = setTimeout(pollLifeFn, 1000);
              } else {
                lifePollTimer = setTimeout(pollLifeFn, 1000);
              }
            }, function () {
              lifePollCount++;
              clearTimeout(lifePollTimer);
              if (lifePollCount > 4) {
                rejectLife();
              } else {
                lifePollTimer = setTimeout(pollLifeFn, 1000);
              }
            }, false, {
              headers: lampacHeaders()
            });
          };
          pollLife();
        });
      };
      this.createSource = function () {
        var createSelf = this;
        return new Promise(function (resolveCreate, rejectCreate) {
          var eventsUrl = createSelf.requestParams(lampacConfig.localhost + "lite/events?life=true");
          network.timeout(8000);
          network.silent(withLampacParams(eventsUrl), function (eventsJson) {
            if (eventsJson.accsdb) {
              return rejectCreate(eventsJson);
            }
            if (eventsJson.life) {
              createSelf.memkey = eventsJson.memkey;
              if (eventsJson.title) {
                if (object.movie.name) {
                  object.movie.name = eventsJson.title;
                }
                if (object.movie.title) {
                  object.movie.title = eventsJson.title;
                }
              }
              filterPanel.render().find(".filter--sort").append("<span class=\"lampac-balanser-loader\" style=\"width: 1.2em; height: 1.2em; margin-top: 0; background: url(./img/loader.svg) no-repeat 50% 50%; background-size: contain; margin-left: 0.5em\"></span>");
              createSelf.lifeSource().then(createSelf.startSource).then(resolveCreate).catch(rejectCreate);
            } else {
              createSelf.startSource(eventsJson).then(resolveCreate).catch(rejectCreate);
            }
          }, rejectCreate, false, {
            headers: lampacHeaders()
          });
        });
      };
      this.create = function () {
        return this.render();
      };
      this.search = function () {
        this.filter({
          source: balancerKeys
        }, this.getChoice());
        this.find();
      };
      this.find = function () {
        this.request(this.requestParams(activeBalancerUrl));
      };
      this.request = function (requestUrl) {
        requestBurst++;
        if (requestBurst < 10) {
          network.native(withLampacParams(requestUrl), this.parse.bind(this), this.doesNotAnswer.bind(this), false, {
            dataType: "text",
            headers: lampacHeaders()
          });
          clearTimeout(requestCooldownTimer);
          requestCooldownTimer = setTimeout(function () {
            requestBurst = 0;
          }, 4000);
        } else {
          this.empty();
        }
      };
      this.parseJsonDate = function (html, selector) {
        try {
          var rootNode = $("<div>" + html + "</div>");
          var parsedItems = [];
          rootNode.find(selector).each(function () {
            var itemNode = $(this);
            var itemJson = JSON.parse(itemNode.attr("data-json"));
            var seasonAttr = itemNode.attr("s");
            var episodeAttr = itemNode.attr("e");
            var itemText = itemNode.text();
            if (!object.movie.name) {
              if (itemText.match(/\d+p/i)) {
                if (!itemJson.quality) {
                  itemJson.quality = {};
                  itemJson.quality[itemText] = itemJson.url;
                }
                itemText = object.movie.title;
              }
              if (itemText == "По умолчанию") {
                itemText = object.movie.title;
              }
            }
            if (episodeAttr) {
              itemJson.episode = parseInt(episodeAttr);
            }
            if (seasonAttr) {
              itemJson.season = parseInt(seasonAttr);
            }
            if (itemText) {
              itemJson.text = itemText;
            }
            itemJson.active = itemNode.hasClass("active");
            parsedItems.push(itemJson);
          });
          return parsedItems;
        } catch (parseError) {
          return [];
        }
      };
      this.getFileUrl = function (fileItem, fileCallback, retried) {
        var fileSelf = this;
        if (Lampa.Storage.field("player") !== "inner" && fileItem.stream && Lampa.Platform.is("apple")) {
          var clonedItem = Lampa.Arrays.clone(fileItem);
          clonedItem.method = "play";
          clonedItem.url = fileItem.stream;
          fileCallback(clonedItem, {});
        } else if (fileItem.method == "play") {
          fileCallback(fileItem, {});
        } else {
          Lampa.Loading.start(function () {
            Lampa.Loading.stop();
            Lampa.Controller.toggle("content");
            network.clear();
          });
          network.native(withLampacParams(fileItem.url), function (fileJson) {
            if (fileJson.rch) {
              if (retried) {
                retried = false;
                Lampa.Loading.stop();
                fileCallback(false, {});
              } else {
                fileSelf.rch(fileJson, function () {
                  Lampa.Loading.stop();
                  fileSelf.getFileUrl(fileItem, fileCallback, true);
                });
              }
            } else {
              Lampa.Loading.stop();
              fileCallback(fileJson, fileJson);
            }
          }, function () {
            Lampa.Loading.stop();
            fileCallback(false, {});
          }, false, {
            headers: lampacHeaders()
          });
        }
      };
      this.toPlayElement = function (playSource) {
        var qualityMap = playSource.qualitys && typeof playSource.qualitys === "object" ? playSource.qualitys : playSource.quality && typeof playSource.quality === "object" ? playSource.quality : undefined;
        var playElement = {
          title: playSource.title,
          url: playSource.url,
          quality: qualityMap,
          timeline: playSource.timeline,
          subtitles: playSource.subtitles,
          segments: playSource.segments,
          callback: playSource.mark,
          season: playSource.season,
          episode: playSource.episode,
          voice_name: playSource.voice_name,
          thumbnail: playSource.thumbnail
        };
        return playElement;
      };
      this.orUrlReserve = function (urlItem) {
        if (urlItem.url && typeof urlItem.url == "string" && urlItem.url.indexOf(" or ") !== -1) {
          var urlParts = urlItem.url.split(" or ");
          urlItem.url = urlParts[0];
          urlItem.url_reserve = urlParts[1];
        }
      };
      this.setDefaultQuality = function (qualityItem) {
        var qualities = null;
        if (qualityItem.qualitys && typeof qualityItem.qualitys === "object") {
          qualities = qualityItem.qualitys;
        } else if (qualityItem.quality && typeof qualityItem.quality === "object") {
          qualities = qualityItem.quality;
        }
        if (!qualities) {
          return;
        }
        qualityItem.qualitys = qualities;
        var preferred = parseInt(Lampa.Storage.field("video_quality_default"), 10);
        for (var qualityKey in qualities) {
          if (!Object.prototype.hasOwnProperty.call(qualities, qualityKey)) {
            continue;
          }
          var qualityUrl = qualities[qualityKey];
          if (typeof qualityUrl !== "string") {
            continue;
          }
          if (qualityUrl.indexOf(" or ") !== -1) {
            qualityUrl = qualityUrl.split(" or ")[0];
            qualities[qualityKey] = qualityUrl;
          }
          if (parseInt(qualityKey, 10) == preferred) {
            qualityItem.url = qualityUrl;
            this.orUrlReserve(qualityItem);
          }
        }
      };
      this.display = function (displayItems) {
        var displaySelf = this;
        this.draw(displayItems, {
          onEnter: function onEnterPlay(enterItem, enterNode) {
            displaySelf.getFileUrl(enterItem, function (resolvedFile, resolvedMeta) {
              if (resolvedFile && resolvedFile.url) {
                var playlist = [];
                var currentPlay = displaySelf.toPlayElement(enterItem);
                currentPlay.url = resolvedFile.url;
                currentPlay.headers = resolvedMeta.headers || resolvedFile.headers;
                currentPlay.quality = resolvedMeta.quality || enterItem.qualitys;
                currentPlay.segments = resolvedMeta.segments || enterItem.segments;
                currentPlay.hls_manifest_timeout = resolvedMeta.hls_manifest_timeout || resolvedFile.hls_manifest_timeout;
                currentPlay.subtitles = resolvedFile.subtitles;
                currentPlay.subtitles_call = resolvedMeta.subtitles_call || resolvedFile.subtitles_call;
                if (resolvedFile.vast && resolvedFile.vast.url) {
                  currentPlay.vast_url = resolvedFile.vast.url;
                  currentPlay.vast_msg = resolvedFile.vast.msg;
                  currentPlay.vast_region = resolvedFile.vast.region;
                  currentPlay.vast_platform = resolvedFile.vast.platform;
                  currentPlay.vast_screen = resolvedFile.vast.screen;
                }
                displaySelf.orUrlReserve(currentPlay);
                displaySelf.setDefaultQuality(currentPlay);
                if (enterItem.season) {
                  displayItems.forEach(function (playlistItem) {
                    var playlistElement = displaySelf.toPlayElement(playlistItem);
                    if (playlistItem == enterItem) {
                      playlistElement.url = resolvedFile.url;
                    } else if (playlistItem.method == "call") {
                      if (Lampa.Storage.field("player") !== "inner") {
                        playlistElement.url = playlistItem.stream;
                        delete playlistElement.quality;
                      } else {
                        playlistElement.url = function (playlistDone) {
                          displaySelf.getFileUrl(playlistItem, function (playlistFile, playlistMeta) {
                            if (playlistFile.url) {
                              playlistElement.url = playlistFile.url;
                              playlistElement.quality = playlistMeta.quality || playlistItem.qualitys;
                              playlistElement.segments = playlistMeta.segments || playlistItem.segments;
                              playlistElement.subtitles = playlistFile.subtitles;
                              displaySelf.orUrlReserve(playlistElement);
                              displaySelf.setDefaultQuality(playlistElement);
                              playlistItem.mark();
                            } else {
                              playlistElement.url = "";
                              Lampa.Noty.show(Lampa.Lang.translate("lampac_nolink"));
                            }
                            playlistDone();
                          }, function () {
                            playlistElement.url = "";
                            playlistDone();
                          });
                        };
                      }
                    } else {
                      playlistElement.url = playlistItem.url;
                    }
                    displaySelf.orUrlReserve(playlistElement);
                    displaySelf.setDefaultQuality(playlistElement);
                    playlist.push(playlistElement);
                  });
                } else {
                  playlist.push(currentPlay);
                }
                if (playlist.length > 1) {
                  currentPlay.playlist = playlist;
                }
                if (currentPlay.url) {
                  var playerItem = currentPlay;
                  playerItem.isonline = true;
                  Lampa.Player.play(playerItem);
                  Lampa.Player.playlist(playlist);
                  if (playerItem.subtitles_call) {
                    displaySelf.loadSubtitles(playerItem.subtitles_call);
                  }
                  enterItem.mark();
                  displaySelf.updateBalanser(activeBalancer);
                } else {
                  Lampa.Noty.show(Lampa.Lang.translate("lampac_nolink"));
                }
              } else {
                Lampa.Noty.show(Lampa.Lang.translate("lampac_nolink"));
              }
            }, true);
          },
          onContextMenu: function onContextFile(menuItem, menuNode, menuHash, menuCallback) {
            displaySelf.getFileUrl(menuItem, function (menuFile) {
              menuCallback({
                file: menuFile.url,
                quality: menuItem.qualitys
              });
            }, true);
          }
        });
        this.filter({
          season: filterData.season.map(function (seasonOption) {
            return seasonOption.title;
          }),
          voice: filterData.voice.map(function (voiceOption) {
            return voiceOption.title;
          })
        }, this.getChoice());
      };
      this.loadSubtitles = function (subtitleUrl) {
        network.silent(withLampacParams(subtitleUrl), function (subtitleData) {
          Lampa.Player.subtitles(subtitleData);
        }, function () {}, false, {
          headers: lampacHeaders()
        });
      };
      this.parse = function (rawResponse) {
        var parsedJson = Lampa.Arrays.decodeJson(rawResponse, {});
        if (Lampa.Arrays.isObject(rawResponse) && rawResponse.rch) {
          parsedJson = rawResponse;
        }
        if (parsedJson.rch) {
          return this.rch(parsedJson);
        }
        try {
          var videoItems = this.parseJsonDate(rawResponse, ".videos__item");
          var voiceButtons = this.parseJsonDate(rawResponse, ".videos__button");
          if (videoItems.length == 1 && videoItems[0].method == "link" && !videoItems[0].similar) {
            filterData.season = videoItems.map(function (seasonLink) {
              return {
                title: seasonLink.text,
                url: seasonLink.url
              };
            });
            this.replaceChoice({
              season: 0
            });
            this.request(videoItems[0].url);
          } else {
            this.activity.loader(false);
            var playableItems = videoItems.filter(function (playableCandidate) {
              return playableCandidate.method == "play" || playableCandidate.method == "call";
            });
            var similarItems = videoItems.filter(function (similarCandidate) {
              return similarCandidate.similar;
            });
            if (playableItems.length) {
              if (voiceButtons.length) {
                filterData.voice = voiceButtons.map(function (voiceButton) {
                  return {
                    title: voiceButton.text,
                    url: voiceButton.url
                  };
                });
                var savedVoiceUrl = this.getChoice(activeBalancer).voice_url;
                var savedVoiceName = this.getChoice(activeBalancer).voice_name;
                var voiceByUrl = voiceButtons.find(function (voiceUrlItem) {
                  return voiceUrlItem.url == savedVoiceUrl;
                });
                var voiceByName = voiceButtons.find(function (voiceNameItem) {
                  return voiceNameItem.text == savedVoiceName;
                });
                var activeVoice = voiceButtons.find(function (activeVoiceItem) {
                  return activeVoiceItem.active;
                });
                if (voiceByUrl && !voiceByUrl.active) {
                  this.replaceChoice({
                    voice: voiceButtons.indexOf(voiceByUrl),
                    voice_name: voiceByUrl.text
                  });
                  this.request(voiceByUrl.url);
                } else if (voiceByName && !voiceByName.active) {
                  this.replaceChoice({
                    voice: voiceButtons.indexOf(voiceByName),
                    voice_name: voiceByName.text
                  });
                  this.request(voiceByName.url);
                } else {
                  if (activeVoice) {
                    this.replaceChoice({
                      voice: voiceButtons.indexOf(activeVoice),
                      voice_name: activeVoice.text
                    });
                  }
                  this.display(playableItems);
                }
              } else {
                this.replaceChoice({
                  voice: 0,
                  voice_url: "",
                  voice_name: ""
                });
                this.display(playableItems);
              }
            } else if (videoItems.length) {
              if (similarItems.length) {
                this.similars(similarItems);
                this.activity.loader(false);
              } else {
                filterData.season = videoItems.map(function (folderItem) {
                  return {
                    title: folderItem.text,
                    url: folderItem.url
                  };
                });
                var savedSeason = this.getChoice(activeBalancer).season;
                var seasonTarget = filterData.season[savedSeason];
                if (!seasonTarget) {
                  seasonTarget = filterData.season[0];
                }
                this.request(seasonTarget.url);
              }
            } else {
              this.doesNotAnswer(parsedJson);
            }
          }
        } catch (parseCatch) {
          this.doesNotAnswer(parseCatch);
        }
      };
      this.similars = function (similarList) {
        var similarSelf = this;
        scroll.clear();
        similarList.forEach(function (similarItem) {
          similarItem.title = similarItem.text;
          similarItem.info = "";
          var similarInfo = [];
          var similarYear = ((similarItem.start_date || similarItem.year || object.movie.release_date || object.movie.first_air_date || "") + "").slice(0, 4);
          if (similarYear) {
            similarInfo.push(similarYear);
          }
          if (similarItem.details) {
            similarInfo.push(similarItem.details);
          }
          var similarTitle = similarItem.title || similarItem.text;
          similarItem.title = similarTitle;
          similarItem.time = similarItem.time || "";
          similarItem.info = similarInfo.join("<span class=\"online-prestige-split\">?</span>");
          var folderNode = Lampa.Template.get("lampac_prestige_folder", similarItem);
          if (similarItem.img) {
            var folderImg = $("<img style=\"height: 7em; width: 7em; border-radius: 0.3em;\"/>");
            folderNode.find(".online-prestige__folder").empty().append(folderImg);
            if (similarItem.img !== undefined) {
              if (similarItem.img.charAt(0) === "/") {
                similarItem.img = lampacConfig.localhost + similarItem.img.substring(1);
              }
              if (similarItem.img.indexOf("/proxyimg") !== -1) {
                similarItem.img = withLampacParams(similarItem.img);
              }
            }
            Lampa.Utils.imgLoad(folderImg, similarItem.img);
          }
          folderNode.on("hover:enter", function () {
            similarSelf.reset();
            similarSelf.request(similarItem.url);
          }).on("hover:focus", function (folderFocus) {
            focusedItem = folderFocus.target;
            scroll.update($(folderFocus.target), true);
          });
          scroll.append(folderNode);
        });
        this.filter({
          season: filterData.season.map(function (folderSeason) {
            return folderSeason.title;
          }),
          voice: filterData.voice.map(function (folderVoice) {
            return folderVoice.title;
          })
        }, this.getChoice());
        Lampa.Controller.enable("content");
      };
      this.getChoice = function (choiceBalanser) {
        var choiceCache = Lampa.Storage.cache("online_choice_" + (choiceBalanser || activeBalancer), 3000, {});
        var choiceForMovie = choiceCache[object.movie.id] || {};
        Lampa.Arrays.extend(choiceForMovie, {
          season: 0,
          voice: 0,
          voice_name: "",
          voice_id: 0,
          episodes_view: {},
          movie_view: ""
        });
        return choiceForMovie;
      };
      this.saveChoice = function (choiceToSave, saveBalanser) {
        var saveCache = Lampa.Storage.cache("online_choice_" + (saveBalanser || activeBalancer), 3000, {});
        saveCache[object.movie.id] = choiceToSave;
        Lampa.Storage.set("online_choice_" + (saveBalanser || activeBalancer), saveCache);
        this.updateBalanser(saveBalanser || activeBalancer);
      };
      this.replaceChoice = function (choicePatch, patchBalanser) {
        var patchedChoice = this.getChoice(patchBalanser);
        Lampa.Arrays.extend(patchedChoice, choicePatch, true);
        this.saveChoice(patchedChoice, patchBalanser);
      };
      this.clearImages = function () {
        imageNodes.forEach(function (imageNode) {
          imageNode.onerror = function () {};
          imageNode.onload = function () {};
          imageNode.src = "";
        });
        imageNodes = [];
      };
      this.reset = function () {
        focusedItem = false;
        clearInterval(switchTimer);
        network.clear();
        this.clearImages();
        scroll.render().find(".empty").remove();
        scroll.clear();
        scroll.reset();
        scroll.body().append(Lampa.Template.get("lampac_content_loading"));
      };
      this.loading = function (isLoading) {
        if (isLoading) {
          this.activity.loader(true);
        } else {
          this.activity.loader(false);
          this.activity.toggle();
        }
      };
      this.filter = function (filterState, filterChoice) {
        var filterSelf = this;
        var filterItems = [];
        var addFilterGroup = function addFilterGroupFn(filterType, filterTitle) {
          var filterChoiceNow = filterSelf.getChoice();
          var filterValues = filterState[filterType];
          var filterOptions = [];
          var selectedIndex = filterChoiceNow[filterType];
          filterValues.forEach(function (filterLabel, filterIndex) {
            filterOptions.push({
              title: filterLabel,
              selected: selectedIndex == filterIndex,
              index: filterIndex
            });
          });
          filterItems.push({
            title: filterTitle,
            subtitle: filterValues[selectedIndex],
            items: filterOptions,
            stype: filterType
          });
        };
        filterState.source = balancerKeys;
        filterItems.push({
          title: Lampa.Lang.translate("torrent_parser_reset"),
          reset: true
        });
        this.saveChoice(filterChoice);
        if (filterState.voice && filterState.voice.length) {
          addFilterGroup("voice", Lampa.Lang.translate("torrent_parser_voice"));
        }
        if (filterState.season && filterState.season.length) {
          addFilterGroup("season", Lampa.Lang.translate("torrent_serial_season"));
        }
        filterPanel.set("filter", filterItems);
        filterPanel.set("sort", balancerKeys.map(function (sortBalanser) {
          return {
            title: balancers[sortBalanser].name,
            source: sortBalanser,
            selected: sortBalanser == activeBalancer,
            ghost: false
          };
        }));
        this.selected(filterState);
      };
      this.selected = function (selectedState) {
        var selectedChoice = this.getChoice();
        var chosenLabels = [];
        for (var chosenKey in selectedChoice) {
          if (selectedState[chosenKey] && selectedState[chosenKey].length) {
            if (chosenKey == "voice") {
              chosenLabels.push(filterLabels[chosenKey] + ": " + selectedState[chosenKey][selectedChoice[chosenKey]]);
            } else if (chosenKey !== "source" && selectedState.season.length >= 1) {
              chosenLabels.push(filterLabels.season + ": " + selectedState[chosenKey][selectedChoice[chosenKey]]);
            }
          }
        }
        filterPanel.chosen("filter", chosenLabels);
        filterPanel.chosen("sort", [balancers[activeBalancer].name]);
      };
      this.getEpisodes = function (seasonNumber, episodesCallback) {
        var episodes = [];
        var tmdbId = object.movie.id;
        if (["cub", "tmdb"].indexOf(object.movie.source || "tmdb") == -1) {
          tmdbId = object.movie.tmdb_id;
        }
        if (typeof tmdbId == "number" && object.movie.name) {
          Lampa.Api.sources.tmdb.get("tv/" + tmdbId + "/season/" + seasonNumber, {}, function (seasonJson) {
            episodes = seasonJson.episodes || [];
            episodesCallback(episodes);
          }, function () {
            episodesCallback(episodes);
          });
        } else {
          episodesCallback(episodes);
        }
      };
      this.watched = function (watchedPatch) {
        var watchedHash = Lampa.Utils.hash(object.movie.number_of_seasons ? object.movie.original_name : object.movie.original_title);
        var watchedCache = Lampa.Storage.cache("online_watched_last", 5000, {});
        if (watchedPatch) {
          if (!watchedCache[watchedHash]) {
            watchedCache[watchedHash] = {};
          }
          Lampa.Arrays.extend(watchedCache[watchedHash], watchedPatch, true);
          Lampa.Storage.set("online_watched_last", watchedCache);
          this.updateWatched();
        } else {
          return watchedCache[watchedHash];
        }
      };
      this.updateWatched = function () {
        var watchedNow = this.watched();
        var watchedBody = scroll.body().find(".online-prestige-watched .online-prestige-watched__body").empty();
        if (watchedNow) {
          var watchedParts = [];
          if (watchedNow.balanser_name) {
            watchedParts.push(watchedNow.balanser_name);
          }
          if (watchedNow.voice_name) {
            watchedParts.push(watchedNow.voice_name);
          }
          if (watchedNow.season) {
            watchedParts.push(Lampa.Lang.translate("torrent_serial_season") + " " + watchedNow.season);
          }
          if (watchedNow.episode) {
            watchedParts.push(Lampa.Lang.translate("torrent_serial_episode") + " " + watchedNow.episode);
          }
          watchedParts.forEach(function (watchedPart) {
            watchedBody.append("<span>" + watchedPart + "</span>");
          });
        } else {
          watchedBody.append("<span>" + Lampa.Lang.translate("lampac_no_watch_history") + "</span>");
        }
      };
      this.draw = function (drawItems) {
        var drawSelf = this;
        var drawOptions = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {};
        if (!drawItems.length) {
          return this.empty();
        }
        scroll.clear();
        if (!object.balanser) {
          scroll.append(Lampa.Template.get("lampac_prestige_watched", {}));
        }
        this.updateWatched();
        this.getEpisodes(drawItems[0].season, function (episodeMeta) {
          var viewedHashes = Lampa.Storage.cache("online_view", 5000, []);
          var isSerial = object.movie.name ? true : false;
          var drawChoice = drawSelf.getChoice();
          var wideScreen = window.innerWidth > 480;
          var resumeNode = false;
          var viewedNode = false;
          drawItems.forEach(function (drawItem, drawIndex) {
            var tmdbEpisode = isSerial && episodeMeta.length && !drawOptions.similars ? episodeMeta.find(function (episodeCandidate) {
              return episodeCandidate.episode_number == drawItem.episode;
            }) : false;
            var episodeNumber = drawItem.episode || drawIndex + 1;
            var savedEpisode = drawChoice.episodes_view[drawItem.season];
            var voiceLabel = drawChoice.voice_name || (filterData.voice[0] ? filterData.voice[0].title : false) || drawItem.voice_name || (isSerial ? "Неизвестно" : drawItem.text) || "Неизвестно";
            var qualityDict = null;
            if (drawItem.quality && typeof drawItem.quality === "object") {
              qualityDict = drawItem.quality;
            } else if (drawItem.qualitys && typeof drawItem.qualitys === "object") {
              qualityDict = drawItem.qualitys;
            }
            if (qualityDict) {
              drawItem.qualitys = qualityDict;
              drawItem.quality = Lampa.Arrays.getKeys(qualityDict)[0] || "";
            }
            Lampa.Arrays.extend(drawItem, {
              voice_name: voiceLabel,
              info: voiceLabel.length > 60 ? voiceLabel.substr(0, 60) + "..." : voiceLabel,
              time: Lampa.Utils.secondsToTime((tmdbEpisode ? tmdbEpisode.runtime : object.movie.runtime) * 60, true)
            });
            var timelineHash = Lampa.Utils.hash(drawItem.season ? [drawItem.season, drawItem.season > 10 ? ":" : "", drawItem.episode, object.movie.original_title].join("") : object.movie.original_title);
            var viewHash = Lampa.Utils.hash(drawItem.season ? [drawItem.season, drawItem.season > 10 ? ":" : "", drawItem.episode, object.movie.original_title, drawItem.voice_name].join("") : object.movie.original_title + drawItem.voice_name);
            var itemHashes = {
              hash_timeline: timelineHash,
              hash_behold: viewHash
            };
            var infoParts = [];
            if (drawItem.season) {
              drawItem.translate_episode_end = drawSelf.getLastEpisode(drawItems);
              drawItem.translate_voice = drawItem.voice_name;
            }
            if (drawItem.text && !tmdbEpisode) {
              drawItem.title = drawItem.text;
            }
            drawItem.timeline = Lampa.Timeline.view(timelineHash);
            if (tmdbEpisode) {
              drawItem.title = tmdbEpisode.name;
              if (drawItem.info.length < 30 && tmdbEpisode.vote_average) {
                infoParts.push(Lampa.Template.get("lampac_prestige_rate", {
                  rate: parseFloat(tmdbEpisode.vote_average + "").toFixed(1)
                }, true));
              }
              if (tmdbEpisode.air_date && wideScreen) {
                infoParts.push(Lampa.Utils.parseTime(tmdbEpisode.air_date).full);
              }
            } else if (object.movie.release_date && wideScreen) {
              infoParts.push(Lampa.Utils.parseTime(object.movie.release_date).full);
            }
            if (!isSerial && object.movie.tagline && drawItem.info.length < 30) {
              infoParts.push(object.movie.tagline);
            }
            if (drawItem.info) {
              infoParts.push(drawItem.info);
            }
            if (infoParts.length) {
              drawItem.info = infoParts.map(function (infoPart) {
                return "<span>" + infoPart + "</span>";
              }).join("<span class=\"online-prestige-split\">?</span>");
            }
            var cardNode = Lampa.Template.get("lampac_prestige_full", drawItem);
            var loaderNode = cardNode.find(".online-prestige__loader");
            var imgWrap = cardNode.find(".online-prestige__img");
            if (object.balanser) {
              imgWrap.hide();
            }
            if (!isSerial) {
              if (drawChoice.movie_view == viewHash) {
                resumeNode = cardNode;
              }
            } else if (typeof savedEpisode !== "undefined" && savedEpisode == episodeNumber) {
              resumeNode = cardNode;
            }
            if (isSerial && !tmdbEpisode) {
              imgWrap.append("<div class=\"online-prestige__episode-number\">" + padNumber(drawItem.episode || drawIndex + 1) + "</div>");
              loaderNode.remove();
            } else if (!isSerial && object.movie.backdrop_path == "undefined") {
              loaderNode.remove();
            } else {
              var cardImg = cardNode.find("img")[0];
              cardImg.onerror = function () {
                cardImg.src = "./img/img_broken.svg";
              };
              cardImg.onload = function () {
                imgWrap.addClass("online-prestige__img--loaded");
                loaderNode.remove();
                if (isSerial) {
                  imgWrap.append("<div class=\"online-prestige__episode-number\">" + padNumber(drawItem.episode || drawIndex + 1) + "</div>");
                }
              };
              cardImg.src = Lampa.TMDB.image("t/p/w300" + (tmdbEpisode ? tmdbEpisode.still_path : object.movie.backdrop_path));
              imageNodes.push(cardImg);
              drawItem.thumbnail = cardImg.src;
            }
            cardNode.find(".online-prestige__timeline").append(Lampa.Timeline.render(drawItem.timeline));
            if (viewedHashes.indexOf(viewHash) !== -1) {
              viewedNode = cardNode;
              cardNode.find(".online-prestige__img").append("<div class=\"online-prestige__viewed\">" + Lampa.Template.get("icon_viewed", {}, true) + "</div>");
            }
            drawItem.mark = function () {
              viewedHashes = Lampa.Storage.cache("online_view", 5000, []);
              if (viewedHashes.indexOf(viewHash) == -1) {
                viewedHashes.push(viewHash);
                Lampa.Storage.set("online_view", viewedHashes);
                if (cardNode.find(".online-prestige__viewed").length == 0) {
                  cardNode.find(".online-prestige__img").append("<div class=\"online-prestige__viewed\">" + Lampa.Template.get("icon_viewed", {}, true) + "</div>");
                }
              }
              drawChoice = drawSelf.getChoice();
              if (!isSerial) {
                drawChoice.movie_view = viewHash;
              } else {
                drawChoice.episodes_view[drawItem.season] = episodeNumber;
              }
              drawSelf.saveChoice(drawChoice);
              var watchedVoice = drawChoice.voice_name || drawItem.voice_name || drawItem.title;
              if (watchedVoice.length > 30) {
                watchedVoice = watchedVoice.slice(0, 30) + "...";
              }
              drawSelf.watched({
                balanser: activeBalancer,
                balanser_name: Lampa.Utils.capitalizeFirstLetter(balancers[activeBalancer] ? balancers[activeBalancer].name.split(" ")[0] : activeBalancer),
                voice_id: drawChoice.voice_id,
                voice_name: watchedVoice,
                episode: drawItem.episode,
                season: drawItem.season
              });
            };
            drawItem.unmark = function () {
              viewedHashes = Lampa.Storage.cache("online_view", 5000, []);
              if (viewedHashes.indexOf(viewHash) !== -1) {
                Lampa.Arrays.remove(viewedHashes, viewHash);
                Lampa.Storage.set("online_view", viewedHashes);
                Lampa.Storage.remove("online_view", viewHash);
                cardNode.find(".online-prestige__viewed").remove();
              }
            };
            drawItem.timeclear = function () {
              drawItem.timeline.percent = 0;
              drawItem.timeline.time = 0;
              drawItem.timeline.duration = 0;
              Lampa.Timeline.update(drawItem.timeline);
            };
            cardNode.on("hover:enter", function () {
              if (object.movie.id) {
                Lampa.Favorite.add("history", object.movie, 100);
              }
              if (drawOptions.onEnter) {
                drawOptions.onEnter(drawItem, cardNode, itemHashes);
              }
            }).on("hover:focus", function (cardFocus) {
              focusedItem = cardFocus.target;
              if (drawOptions.onFocus) {
                drawOptions.onFocus(drawItem, cardNode, itemHashes);
              }
              scroll.update($(cardFocus.target), true);
            });
            if (drawOptions.onRender) {
              drawOptions.onRender(drawItem, cardNode, itemHashes);
            }
            drawSelf.contextMenu({
              html: cardNode,
              element: drawItem,
              onFile: function onFileReady(fileInfo) {
                if (drawOptions.onContextMenu) {
                  drawOptions.onContextMenu(drawItem, cardNode, itemHashes, fileInfo);
                }
              },
              onClearAllMark: function clearAllMarks() {
                drawItems.forEach(function (markItem) {
                  markItem.unmark();
                });
              },
              onClearAllTime: function clearAllTimes() {
                drawItems.forEach(function (timeItem) {
                  timeItem.timeclear();
                });
              }
            });
            scroll.append(cardNode);
          });
          if (isSerial && episodeMeta.length > drawItems.length && !drawOptions.similars) {
            var upcomingEpisodes = episodeMeta.slice(drawItems.length);
            upcomingEpisodes.forEach(function (upcomingEpisode) {
              var upcomingInfo = [];
              if (upcomingEpisode.vote_average) {
                upcomingInfo.push(Lampa.Template.get("lampac_prestige_rate", {
                  rate: parseFloat(upcomingEpisode.vote_average + "").toFixed(1)
                }, true));
              }
              if (upcomingEpisode.air_date) {
                upcomingInfo.push(Lampa.Utils.parseTime(upcomingEpisode.air_date).full);
              }
              var airDate = new Date((upcomingEpisode.air_date + "").replace(/-/g, "/"));
              var nowMs = Date.now();
              var daysLeft = Math.round((airDate.getTime() - nowMs) / 86400000);
              var daysLeftLabel = Lampa.Lang.translate("full_episode_days_left") + ": " + daysLeft;
              var upcomingNode = Lampa.Template.get("lampac_prestige_full", {
                time: Lampa.Utils.secondsToTime((upcomingEpisode ? upcomingEpisode.runtime : object.movie.runtime) * 60, true),
                info: upcomingInfo.length ? upcomingInfo.map(function (upcomingPart) {
                  return "<span>" + upcomingPart + "</span>";
                }).join("<span class=\"online-prestige-split\">?</span>") : "",
                title: upcomingEpisode.name,
                quality: daysLeft > 0 ? daysLeftLabel : ""
              });
              var upcomingLoader = upcomingNode.find(".online-prestige__loader");
              var upcomingImgWrap = upcomingNode.find(".online-prestige__img");
              var upcomingSeason = drawItems[0] ? drawItems[0].season : 1;
              upcomingNode.find(".online-prestige__timeline").append(Lampa.Timeline.render(Lampa.Timeline.view(Lampa.Utils.hash([upcomingSeason, upcomingEpisode.episode_number, object.movie.original_title].join("")))));
              var upcomingImg = upcomingNode.find("img")[0];
              if (upcomingEpisode.still_path) {
                upcomingImg.onerror = function () {
                  upcomingImg.src = "./img/img_broken.svg";
                };
                upcomingImg.onload = function () {
                  upcomingImgWrap.addClass("online-prestige__img--loaded");
                  upcomingLoader.remove();
                  upcomingImgWrap.append("<div class=\"online-prestige__episode-number\">" + padNumber(upcomingEpisode.episode_number) + "</div>");
                };
                upcomingImg.src = Lampa.TMDB.image("t/p/w300" + upcomingEpisode.still_path);
                imageNodes.push(upcomingImg);
              } else {
                upcomingLoader.remove();
                upcomingImgWrap.append("<div class=\"online-prestige__episode-number\">" + padNumber(upcomingEpisode.episode_number) + "</div>");
              }
              upcomingNode.on("hover:focus", function (upcomingFocus) {
                focusedItem = upcomingFocus.target;
                scroll.update($(upcomingFocus.target), true);
              });
              upcomingNode.css("opacity", "0.5");
              scroll.append(upcomingNode);
            });
          }
          if (resumeNode) {
            focusedItem = resumeNode[0];
          } else if (viewedNode) {
            focusedItem = viewedNode[0];
          }
          Lampa.Controller.enable("content");
        });
      };
      this.contextMenu = function (menuConfig) {
        menuConfig.html.on("hover:long", function () {
          function showFileMenu(fileMenuData) {
            var controllerName = Lampa.Controller.enabled().name;
            var menuItems = [];
            if (Lampa.Platform.is("webos")) {
              menuItems.push({
                title: Lampa.Lang.translate("player_lauch") + " - Webos",
                player: "webos"
              });
            }
            if (Lampa.Platform.is("android")) {
              menuItems.push({
                title: Lampa.Lang.translate("player_lauch") + " - Android",
                player: "android"
              });
            }
            menuItems.push({
              title: Lampa.Lang.translate("player_lauch") + " - Lampa",
              player: "lampa"
            });
            menuItems.push({
              title: Lampa.Lang.translate("lampac_video"),
              separator: true
            });
            menuItems.push({
              title: Lampa.Lang.translate("torrent_parser_label_title"),
              mark: true
            });
            menuItems.push({
              title: Lampa.Lang.translate("torrent_parser_label_cancel_title"),
              unmark: true
            });
            menuItems.push({
              title: Lampa.Lang.translate("time_reset"),
              timeclear: true
            });
            if (fileMenuData) {
              menuItems.push({
                title: Lampa.Lang.translate("copy_link"),
                copylink: true
              });
            }
            if (window.lampac_online_context_menu) {
              window.lampac_online_context_menu.push(menuItems, fileMenuData, menuConfig);
            }
            menuItems.push({
              title: Lampa.Lang.translate("more"),
              separator: true
            });
            if (Lampa.Account.logged() && menuConfig.element && typeof menuConfig.element.season !== "undefined" && menuConfig.element.translate_voice) {
              menuItems.push({
                title: Lampa.Lang.translate("lampac_voice_subscribe"),
                subscribe: true
              });
            }
            menuItems.push({
              title: Lampa.Lang.translate("lampac_clear_all_marks"),
              clearallmark: true
            });
            menuItems.push({
              title: Lampa.Lang.translate("lampac_clear_all_timecodes"),
              timeclearall: true
            });
            Lampa.Select.show({
              title: Lampa.Lang.translate("title_action"),
              items: menuItems,
              onBack: function menuBack() {
                Lampa.Controller.toggle(controllerName);
              },
              onSelect: function menuSelect(menuAction) {
                if (menuAction.mark) {
                  menuConfig.element.mark();
                }
                if (menuAction.unmark) {
                  menuConfig.element.unmark();
                }
                if (menuAction.timeclear) {
                  menuConfig.element.timeclear();
                }
                if (menuAction.clearallmark) {
                  menuConfig.onClearAllMark();
                }
                if (menuAction.timeclearall) {
                  menuConfig.onClearAllTime();
                }
                if (window.lampac_online_context_menu) {
                  window.lampac_online_context_menu.onSelect(menuAction, menuConfig);
                }
                Lampa.Controller.toggle(controllerName);
                if (menuAction.player) {
                  Lampa.Player.runas(menuAction.player);
                  menuConfig.html.trigger("hover:enter");
                }
                if (menuAction.copylink) {
                  if (fileMenuData.quality) {
                    var qualityLinks = [];
                    for (var qualityName in fileMenuData.quality) {
                      qualityLinks.push({
                        title: qualityName,
                        file: fileMenuData.quality[qualityName]
                      });
                    }
                    Lampa.Select.show({
                      title: Lampa.Lang.translate("settings_server_links"),
                      items: qualityLinks,
                      onBack: function qualityBack() {
                        Lampa.Controller.toggle(controllerName);
                      },
                      onSelect: function qualitySelect(qualityChoice) {
                        Lampa.Utils.copyTextToClipboard(qualityChoice.file, function () {
                          Lampa.Noty.show(Lampa.Lang.translate("copy_secuses"));
                        }, function () {
                          Lampa.Noty.show(Lampa.Lang.translate("copy_error"));
                        });
                      }
                    });
                  } else {
                    Lampa.Utils.copyTextToClipboard(fileMenuData.file, function () {
                      Lampa.Noty.show(Lampa.Lang.translate("copy_secuses"));
                    }, function () {
                      Lampa.Noty.show(Lampa.Lang.translate("copy_error"));
                    });
                  }
                }
                if (menuAction.subscribe) {
                  Lampa.Account.subscribeToTranslation({
                    card: object.movie,
                    season: menuConfig.element.season,
                    episode: menuConfig.element.translate_episode_end,
                    voice: menuConfig.element.translate_voice
                  }, function () {
                    Lampa.Noty.show(Lampa.Lang.translate("lampac_voice_success"));
                  }, function () {
                    Lampa.Noty.show(Lampa.Lang.translate("lampac_voice_error"));
                  });
                }
              }
            });
          }
          menuConfig.onFile(showFileMenu);
        }).on("hover:focus", function () {
          if (Lampa.Helper) {
            Lampa.Helper.show("online_file", Lampa.Lang.translate("helper_online_file"), menuConfig.html);
          }
        });
      };
      this.empty = function () {
        var emptyNode = Lampa.Template.get("lampac_does_not_answer", {});
        emptyNode.find(".online-empty__buttons").remove();
        emptyNode.find(".online-empty__title").text(Lampa.Lang.translate("empty_title_two"));
        emptyNode.find(".online-empty__time").text(Lampa.Lang.translate("empty_text"));
        scroll.clear();
        scroll.append(emptyNode);
        this.loading(false);
      };
      this.noConnectToServer = function (serverError) {
        try {
          var serverErrorNode = Lampa.Template.get("lampac_does_not_answer", {});
          serverErrorNode.find(".online-empty__buttons").remove();
          serverErrorNode.find(".online-empty__title").text(Lampa.Lang.translate("title_error"));
          serverErrorNode.find(".online-empty__time").text(serverError && serverError.accsdb ? serverError.msg : Lampa.Lang.translate("lampac_does_not_answer_text").replace("{balanser}", balancers && activeBalancer && balancers[activeBalancer] && balancers[activeBalancer].name || activeBalancer || LAMPAC_SERVER));
          scroll.clear();
          scroll.append(serverErrorNode);
          this.loading(false);
        } catch (_0xanswer_err) {
          try {
            this.loading(false);
            this.empty();
          } catch (_0xanswer_err2) {}
        }
      };
      this.doesNotAnswer = function (answerError) {
        var answerSelf = this;
        this.reset();
        var answerNode = Lampa.Template.get("lampac_does_not_answer", {
          balanser: activeBalancer
        });
        if (answerError && answerError.accsdb) {
          answerNode.find(".online-empty__title").html(answerError.msg);
        }
        var secondsLeft = answerError && answerError.accsdb ? 10 : 5;
        answerNode.find(".cancel").on("hover:enter", function () {
          clearInterval(switchTimer);
        });
        answerNode.find(".change").on("hover:enter", function () {
          clearInterval(switchTimer);
          filterPanel.render().find(".filter--sort").trigger("hover:enter");
        });
        scroll.clear();
        scroll.append(answerNode);
        this.loading(false);
        switchTimer = setInterval(function () {
          secondsLeft--;
          answerNode.find(".timeout").text(secondsLeft);
          if (secondsLeft == 0) {
            clearInterval(switchTimer);
            var switchKeys = Lampa.Arrays.getKeys(balancers);
            var currentIndex = switchKeys.indexOf(activeBalancer);
            var nextKey = switchKeys[currentIndex + 1];
            if (!nextKey) {
              nextKey = switchKeys[0];
            }
            activeBalancer = nextKey;
            if (Lampa.Activity.active().activity == answerSelf.activity) {
              answerSelf.changeBalanser(activeBalancer);
            }
          }
        }, 1000);
      };
      this.getLastEpisode = function (episodeList) {
        var maxEpisode = 0;
        episodeList.forEach(function (episodeItem) {
          if (typeof episodeItem.episode !== "undefined") {
            maxEpisode = Math.max(maxEpisode, parseInt(episodeItem.episode));
          }
        });
        return maxEpisode;
      };
      this.start = function () {
        if (Lampa.Activity.active().activity !== this.activity) {
          return;
        }
        if (!initialized) {
          initialized = true;
          this.initialize();
        }
        Lampa.Background.immediately(Lampa.Utils.cardImgBackgroundBlur(object.movie));
        Lampa.Controller.add("content", {
          toggle: function controllerToggle() {
            Lampa.Controller.collectionSet(scroll.render(), explorer.render());
            Lampa.Controller.collectionFocus(focusedItem || false, scroll.render());
          },
          gone: function controllerGone() {
            clearTimeout(switchTimer);
            clearInterval(switchTimer);
            clearTimeout(lifePollTimer);
            clearTimeout(connectWatchTimer);
            clearTimeout(requestCooldownTimer);
            try {
              network.clear();
            } catch (_0xgone_err) {}
            try {
              filterPanel.render().find(".selector").off("hover:enter");
            } catch (_0xgone_off_err) {}
          },
          up: function controllerUp() {
            if (Navigator.canmove("up")) {
              Navigator.move("up");
            } else {
              Lampa.Controller.toggle("head");
            }
          },
          down: function controllerDown() {
            Navigator.move("down");
          },
          right: function controllerRight() {
            if (Navigator.canmove("right")) {
              Navigator.move("right");
            } else {
              filterPanel.show(Lampa.Lang.translate("title_filter"), "filter");
            }
          },
          left: function controllerLeft() {
            if (Navigator.canmove("left")) {
              Navigator.move("left");
            } else {
              Lampa.Controller.toggle("menu");
            }
          },
          back: this.back.bind(this)
        });
        Lampa.Controller.toggle("content");
      };
      this.render = function () {
        return explorer.render();
      };
      this.back = function () {
        Lampa.Activity.backward();
      };
      this.pause = function () {};
      this.stop = function () {};
      this.destroy = function () {
        network.clear();
        this.clearImages();
        try {
          filterPanel.render().find(".selector").off("hover:enter");
        } catch (_0xdestroy_off_err) {}
        if (filterPanel.destroy) {
          filterPanel.destroy();
        }
        explorer.destroy();
        scroll.destroy();
        clearInterval(switchTimer);
        clearTimeout(switchTimer);
        clearTimeout(lifePollTimer);
        clearTimeout(connectWatchTimer);
        clearTimeout(requestCooldownTimer);
      };
    }
    function registerSearchSource(sourceTitle, sourcePath) {
      var searchRequest = new Lampa.Reguest();
      searchRequest.timeout(8000);
      var searchSource = {
        title: sourceTitle,
        search: function (searchParams, searchDone) {
          function collectSearchResults(searchJson) {
            var searchKeys = filterHiddenBalancers(Lampa.Arrays.getKeys(searchJson));
            if (searchKeys.length) {
              var searchStatus = new Lampa.Status(searchKeys.length);
              searchStatus.onComplite = function (searchBatch) {
                var searchGroups = [];
                searchKeys.forEach(function (searchKeyName) {
                  var searchEntry = searchBatch[searchKeyName];
                  if (searchEntry && searchEntry.data && searchEntry.type == "similar") {
                    var searchCards = searchEntry.data.map(function (searchCard) {
                      searchCard.title = Lampa.Utils.capitalizeFirstLetter(searchCard.title);
                      searchCard.release_date = searchCard.year || "0000";
                      searchCard.balanser = sourcePath;
                      if (searchCard.img !== undefined) {
                        if (searchCard.img.charAt(0) === "/") {
                          searchCard.img = lampacConfig.localhost + searchCard.img.substring(1);
                        }
                        if (searchCard.img.indexOf("/proxyimg") !== -1) {
                          searchCard.img = withLampacParams(searchCard.img);
                        }
                      }
                      return searchCard;
                    });
                    searchGroups.push({
                      title: searchKeyName,
                      results: searchCards
                    });
                  }
                });
                searchDone(searchGroups);
              };
              searchKeys.forEach(function (searchBalancer) {
                searchRequest.silent(withLampacParams(searchJson[searchBalancer]), function (searchBalancerJson) {
                  searchStatus.append(searchBalancer, searchBalancerJson);
                }, function () {
                  searchStatus.error();
                }, false, {
                  headers: lampacHeaders()
                });
              });
            } else {
              searchDone([]);
            }
          }
          searchRequest.silent(withLampacParams(lampacConfig.localhost + "lite/" + sourcePath + "?title=" + searchParams.query), function (firstSearchJson) {
            if (firstSearchJson.rch) {
              ensureRchClient(firstSearchJson, function () {
                searchRequest.silent(withLampacParams(lampacConfig.localhost + "lite/" + sourcePath + "?title=" + searchParams.query), function (retrySearchJson) {
                  collectSearchResults(retrySearchJson);
                }, function () {
                  searchDone([]);
                }, false, {
                  headers: lampacHeaders()
                });
              });
            } else {
              collectSearchResults(firstSearchJson);
            }
          }, function () {
            searchDone([]);
          }, false, {
            headers: lampacHeaders()
          });
        },
        onCancel: function () {
          searchRequest.clear();
        },
        params: {
          lazy: true,
          align_left: true,
          card_events: {
            onMenu: function () {}
          }
        },
        onMore: function (moreItem, moreDone) {
          moreDone();
        },
        onSelect: function (selectedSearch, selectDone) {
          selectDone();
          Lampa.Activity.push({
            url: selectedSearch.element.url,
            title: "Lampac - " + selectedSearch.element.title,
            component: "lampac",
            movie: selectedSearch.element,
            page: 1,
            search: selectedSearch.element.title,
            clarification: true,
            balanser: selectedSearch.element.balanser,
            noinfo: true
          });
        }
      };
      Lampa.Search.addSource(searchSource);
    }
    function initPlugin() {
      window.lampac_plugin = true;
      var pluginManifest = {
        type: "video",
        version: "7.7.7",
        name: "Korin Cinema",
        description: "Плагин для просмотра онлайн сериалов и фильмов",
        component: "cinema_online",
        onContextMenu: function pluginContextMenu(contextCard) {
          return {
            name: Lampa.Lang.translate("lampac_watch"),
            description: ""
          };
        },
        onContextLauch: function pluginContextLaunch(launchCard) {
          registerTemplates();
          Lampa.Component.add("cinema_online", KorinCinemaComponent);
          var launchHash = Lampa.Utils.hash(launchCard.number_of_seasons ? launchCard.original_name : launchCard.original_title);
          var launchClarification = Lampa.Storage.get("clarification_search", "{}");
          Lampa.Activity.push({
            url: "",
            title: Lampa.Lang.translate("title_online"),
            component: "cinema_online",
            search: launchClarification[launchHash] ? launchClarification[launchHash] : launchCard.title,
            search_one: launchCard.title,
            search_two: launchCard.original_title,
            movie: launchCard,
            page: 1,
            clarification: launchClarification[launchHash] ? true : false
          });
        }
      };
      registerSearchSource("Korin Cinema", "spider");
      registerSearchSource("Korin Cinema - Anime", "spider/anime");
      Lampa.Manifest.plugins = pluginManifest;
      Lampa.Lang.add({
        lampac_watch: {
          ru: "Смотреть онлайн",
          en: "Watch online",
          uk: "Дивитися онлайн",
          zh: "????"
        },
        lampac_video: {
          ru: "Видео",
          en: "Video",
          uk: "Відео",
          zh: "??"
        },
        lampac_no_watch_history: {
          ru: "Нет истории просмотра",
          en: "No browsing history",
          uk: "Немає історії перегляду",
          zh: "??????"
        },
        lampac_nolink: {
          ru: "Не удалось извлечь ссылку",
          uk: "Неможливо отримати посилання",
          en: "Failed to fetch link",
          zh: "??????"
        },
        lampac_balanser: {
          ru: "Источник",
          uk: "Джерело",
          en: "Source",
          zh: "??"
        },
        helper_online_file: {
          ru: "Удерживайте клавишу \"ОК\" для вызова контекстного меню",
          uk: "Утримуйте клавішу \"ОК\" для виклику контекстного меню",
          en: "Hold the \"OK\" key to bring up the context menu",
          zh: "??\"??\"????????"
        },
        title_online: {
          ru: "Онлайн",
          uk: "Онлайн",
          en: "Online",
          zh: "???"
        },
        lampac_voice_subscribe: {
          ru: "Подписаться на перевод",
          uk: "Підписатися на переклад",
          en: "Subscribe to translation",
          zh: "????"
        },
        lampac_voice_success: {
          ru: "Вы успешно подписались",
          uk: "Ви успішно підписалися",
          en: "You have successfully subscribed",
          zh: "??????"
        },
        lampac_voice_error: {
          ru: "Возникла ошибка",
          uk: "Виникла помилка",
          en: "An error has occurred",
          zh: "?????"
        },
        lampac_clear_all_marks: {
          ru: "Очистить все метки",
          uk: "Очистити всі мітки",
          en: "Clear all labels",
          zh: "??????"
        },
        lampac_clear_all_timecodes: {
          ru: "Очистить все тайм-коды",
          uk: "Очистити всі тайм-коди",
          en: "Clear all timecodes",
          zh: "????????"
        },
        lampac_change_balanser: {
          ru: "Изменить балансер",
          uk: "Змінити балансер",
          en: "Change balancer",
          zh: "?????"
        },
        lampac_balanser_dont_work: {
          ru: "Поиск на ({balanser}) не дал результатов",
          uk: "Пошук на ({balanser}) не дав результатів",
          en: "Search on ({balanser}) did not return any results",
          zh: "?? ({balanser}) ???????"
        },
        lampac_balanser_timeout: {
          ru: "Источник будет переключен автоматически через <span class=\"timeout\">10</span> секунд.",
          uk: "Джерело буде автоматично переключено через <span class=\"timeout\">10</span> секунд.",
          en: "The source will be switched automatically after <span class=\"timeout\">10</span> seconds.",
          zh: "?????<span class=\"timeout\">10</span>???????"
        },
        lampac_does_not_answer_text: {
          ru: "Поиск на ({balanser}) не дал результатов",
          uk: "Пошук на ({balanser}) не дав результатів",
          en: "Search on ({balanser}) did not return any results",
          zh: "?? ({balanser}) ???????"
        }
      });
      Lampa.Template.add("lampac_css", "\n        <style>\n        @charset 'UTF-8';.online-prestige{position:relative;-webkit-border-radius:.3em;border-radius:.3em;background-color:rgba(0,0,0,0.3);display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex}.online-prestige__body{padding:1.2em;line-height:1.3;-webkit-box-flex:1;-webkit-flex-grow:1;-moz-box-flex:1;-ms-flex-positive:1;flex-grow:1;position:relative}@media screen and (max-width:480px){.online-prestige__body{padding:.8em 1.2em}}.online-prestige__img{position:relative;width:13em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0;min-height:8.2em}.online-prestige__img>img{position:absolute;top:0;left:0;width:100%;height:100%;-o-object-fit:cover;object-fit:cover;-webkit-border-radius:.3em;border-radius:.3em;opacity:0;-webkit-transition:opacity .3s;-o-transition:opacity .3s;-moz-transition:opacity .3s;transition:opacity .3s}.online-prestige__img--loaded>img{opacity:1}@media screen and (max-width:480px){.online-prestige__img{width:7em;min-height:6em}}.online-prestige__folder{padding:1em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.online-prestige__folder>svg{width:4.4em !important;height:4.4em !important}.online-prestige__viewed{position:absolute;top:1em;left:1em;background:rgba(0,0,0,0.45);-webkit-border-radius:100%;border-radius:100%;padding:.25em;font-size:.76em}.online-prestige__viewed>svg{width:1.5em !important;height:1.5em !important}.online-prestige__episode-number{position:absolute;top:0;left:0;right:0;bottom:0;display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-moz-box-align:center;-ms-flex-align:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;-moz-box-pack:center;-ms-flex-pack:center;justify-content:center;font-size:2em}.online-prestige__loader{position:absolute;top:50%;left:50%;width:2em;height:2em;margin-left:-1em;margin-top:-1em;background:url(./img/loader.svg) no-repeat center center;-webkit-background-size:contain;-o-background-size:contain;background-size:contain}.online-prestige__head,.online-prestige__footer{display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex;-webkit-box-pack:justify;-webkit-justify-content:space-between;-moz-box-pack:justify;-ms-flex-pack:justify;justify-content:space-between;-webkit-box-align:center;-webkit-align-items:center;-moz-box-align:center;-ms-flex-align:center;align-items:center}.online-prestige__timeline{margin:.8em 0}.online-prestige__timeline>.time-line{display:block !important}.online-prestige__title{font-size:1.7em;overflow:hidden;-o-text-overflow:ellipsis;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:1;line-clamp:1;-webkit-box-orient:vertical}@media screen and (max-width:480px){.online-prestige__title{font-size:1.4em}}.online-prestige__time{padding-left:2em}.online-prestige__info{display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-moz-box-align:center;-ms-flex-align:center;align-items:center}.online-prestige__info>*{overflow:hidden;-o-text-overflow:ellipsis;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:1;line-clamp:1;-webkit-box-orient:vertical}.online-prestige__quality{padding-left:1em;white-space:nowrap}.online-prestige__scan-file{position:absolute;bottom:0;left:0;right:0}.online-prestige__scan-file .broadcast__scan{margin:0}.online-prestige .online-prestige-split{font-size:.8em;margin:0 1em;-webkit-flex-shrink:0;-ms-flex-negative:0;flex-shrink:0}.online-prestige.focus::after{content:'';position:absolute;top:-0.6em;left:-0.6em;right:-0.6em;bottom:-0.6em;-webkit-border-radius:.7em;border-radius:.7em;border:solid .3em #fff;z-index:-1;pointer-events:none}.online-prestige+.online-prestige{margin-top:1.5em}.online-prestige--folder .online-prestige__footer{margin-top:.8em}.online-prestige-watched{padding:1em}.online-prestige-watched__icon>svg{width:1.5em;height:1.5em}.online-prestige-watched__body{padding-left:1em;padding-top:.1em;display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex;-webkit-flex-wrap:wrap;-ms-flex-wrap:wrap;flex-wrap:wrap}.online-prestige-watched__body>span+span::before{content:' ? ';vertical-align:top;display:inline-block;margin:0 .5em}.online-prestige-rate{display:-webkit-inline-box;display:-webkit-inline-flex;display:-moz-inline-box;display:-ms-inline-flexbox;display:inline-flex;-webkit-box-align:center;-webkit-align-items:center;-moz-box-align:center;-ms-flex-align:center;align-items:center}.online-prestige-rate>svg{width:1.3em !important;height:1.3em !important}.online-prestige-rate>span{font-weight:600;font-size:1.1em;padding-left:.7em}.online-empty{line-height:1.4}.online-empty__title{font-size:1.8em;margin-bottom:.3em}.online-empty__time{font-size:1.2em;font-weight:300;margin-bottom:1.6em}.online-empty__buttons{display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex}.online-empty__buttons>*+*{margin-left:1em}.online-empty__button{background:rgba(0,0,0,0.3);font-size:1.2em;padding:.5em 1.2em;-webkit-border-radius:.2em;border-radius:.2em;margin-bottom:2.4em}.online-empty__button.focus{background:#fff;color:black}.online-empty__templates .online-empty-template:nth-child(2){opacity:.5}.online-empty__templates .online-empty-template:nth-child(3){opacity:.2}.online-empty-template{background-color:rgba(255,255,255,0.3);padding:1em;display:-webkit-box;display:-webkit-flex;display:-moz-box;display:-ms-flexbox;display:flex;-webkit-box-align:center;-webkit-align-items:center;-moz-box-align:center;-ms-flex-align:center;align-items:center;-webkit-border-radius:.3em;border-radius:.3em}.online-empty-template>*{background:rgba(0,0,0,0.3);-webkit-border-radius:.3em;border-radius:.3em}.online-empty-template__ico{width:4em;height:4em;margin-right:2.4em}.online-empty-template__body{height:1.7em;width:70%}.online-empty-template+.online-empty-template{margin-top:1em}\n        </style>\n    ");
      $("body").append(Lampa.Template.get("lampac_css", {}, true));
      function registerTemplates() {
        Lampa.Template.add("lampac_prestige_full", "<div class=\"online-prestige online-prestige--full selector\">\n            <div class=\"online-prestige__img\">\n                <img alt=\"\">\n                <div class=\"online-prestige__loader\"></div>\n            </div>\n            <div class=\"online-prestige__body\">\n                <div class=\"online-prestige__head\">\n                    <div class=\"online-prestige__title\">{title}</div>\n                    <div class=\"online-prestige__time\">{time}</div>\n                </div>\n\n                <div class=\"online-prestige__timeline\"></div>\n\n                <div class=\"online-prestige__footer\">\n                    <div class=\"online-prestige__info\">{info}</div>\n                    <div class=\"online-prestige__quality\">{quality}</div>\n                </div>\n            </div>\n        </div>");
        Lampa.Template.add("lampac_content_loading", "<div class=\"online-empty\">\n            <div class=\"broadcast__scan\"><div></div></div>\n\t\t\t\n            <div class=\"online-empty__templates\">\n                <div class=\"online-empty-template selector\">\n                    <div class=\"online-empty-template__ico\"></div>\n                    <div class=\"online-empty-template__body\"></div>\n                </div>\n                <div class=\"online-empty-template\">\n                    <div class=\"online-empty-template__ico\"></div>\n                    <div class=\"online-empty-template__body\"></div>\n                </div>\n                <div class=\"online-empty-template\">\n                    <div class=\"online-empty-template__ico\"></div>\n                    <div class=\"online-empty-template__body\"></div>\n                </div>\n            </div>\n        </div>");
        Lampa.Template.add("lampac_does_not_answer", "<div class=\"online-empty\">\n            <div class=\"online-empty__title\">\n                #{lampac_balanser_dont_work}\n            </div>\n            <div class=\"online-empty__time\">\n                #{lampac_balanser_timeout}\n            </div>\n            <div class=\"online-empty__buttons\">\n                <div class=\"online-empty__button selector cancel\">#{cancel}</div>\n                <div class=\"online-empty__button selector change\">#{lampac_change_balanser}</div>\n            </div>\n            <div class=\"online-empty__templates\">\n                <div class=\"online-empty-template\">\n                    <div class=\"online-empty-template__ico\"></div>\n                    <div class=\"online-empty-template__body\"></div>\n                </div>\n                <div class=\"online-empty-template\">\n                    <div class=\"online-empty-template__ico\"></div>\n                    <div class=\"online-empty-template__body\"></div>\n                </div>\n                <div class=\"online-empty-template\">\n                    <div class=\"online-empty-template__ico\"></div>\n                    <div class=\"online-empty-template__body\"></div>\n                </div>\n            </div>\n        </div>");
        Lampa.Template.add("lampac_prestige_rate", "<div class=\"online-prestige-rate\">\n            <svg width=\"17\" height=\"16\" viewBox=\"0 0 17 16\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n                <path d=\"M8.39409 0.192139L10.99 5.30994L16.7882 6.20387L12.5475 10.4277L13.5819 15.9311L8.39409 13.2425L3.20626 15.9311L4.24065 10.4277L0 6.20387L5.79819 5.30994L8.39409 0.192139Z\" fill=\"#fff\"></path>\n            </svg>\n            <span>{rate}</span>\n        </div>");
        Lampa.Template.add("lampac_prestige_folder", "<div class=\"online-prestige online-prestige--folder selector\">\n            <div class=\"online-prestige__folder\">\n                <svg viewBox=\"0 0 128 112\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n                    <rect y=\"20\" width=\"128\" height=\"92\" rx=\"13\" fill=\"white\"></rect>\n                    <path d=\"M29.9963 8H98.0037C96.0446 3.3021 91.4079 0 86 0H42C36.5921 0 31.9555 3.3021 29.9963 8Z\" fill=\"white\" fill-opacity=\"0.23\"></path>\n                    <rect x=\"11\" y=\"8\" width=\"106\" height=\"76\" rx=\"13\" fill=\"white\" fill-opacity=\"0.51\"></rect>\n                </svg>\n            </div>\n            <div class=\"online-prestige__body\">\n                <div class=\"online-prestige__head\">\n                    <div class=\"online-prestige__title\">{title}</div>\n                    <div class=\"online-prestige__time\">{time}</div>\n                </div>\n\n                <div class=\"online-prestige__footer\">\n                    <div class=\"online-prestige__info\">{info}</div>\n                </div>\n            </div>\n        </div>");
        Lampa.Template.add("lampac_prestige_watched", "<div class=\"online-prestige online-prestige-watched selector\">\n            <div class=\"online-prestige-watched__icon\">\n                <svg width=\"21\" height=\"21\" viewBox=\"0 0 21 21\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n                    <circle cx=\"10.5\" cy=\"10.5\" r=\"9\" stroke=\"currentColor\" stroke-width=\"3\"/>\n                    <path d=\"M14.8477 10.5628L8.20312 14.399L8.20313 6.72656L14.8477 10.5628Z\" fill=\"currentColor\"/>\n                </svg>\n            </div>\n            <div class=\"online-prestige-watched__body\">\n                \n            </div>\n        </div>");
      }
      var watchButtonHtml = '<div class="full-start__button selector cinema--online lampac--button" data-subtitle="' + pluginManifest.name + ' v' + pluginManifest.version + '">\n        <svg xmlns="http://www.w3.org/2000/svg" width="28" height="29" viewBox="0 0 24 24"><path fill="currentColor" d="M11.585.031c-.342.087-.603.22-.94.478c-.354.273-.644.582-1.038 1.11c-.748 1.01-1.475 2.337-2.332 4.265c-.105.236-.198.43-.205.43a10 10 0 0 1-.211-.655c-.442-1.47-.77-2.426-1.095-3.196C5.254 1.25 4.793.638 4.234.43a1.25 1.25 0 0 0-.795.007c-.565.23-.985.838-1.318 1.914c-.522 1.676-.96 4.53-1.472 9.6c-.478 4.69-.675 7.526-.646 9.257c.012.835.045 1.181.15 1.62c.187.792.622 1.206 1.225 1.163c.159-.013.216-.03.392-.134c.173-.102.247-.17.434-.391c.504-.602.976-1.62 1.952-4.22c.364-.967 1.967-5.397 1.967-5.434c0-.026-.703-2.417-.822-2.8l-.04-.123l-.034.076c-.064.143-.72 1.934-1.448 3.952c-1 2.772-1.577 4.32-1.884 5.06l-.097.239l.012-.267c.01-.146.026-.495.038-.773c.086-1.766.33-4.554.703-8.068c.375-3.536.708-5.842 1.043-7.227c.1-.414.26-.959.294-1.004c.024-.027.233.424.404.871c.356.934.636 1.816 1.515 4.774c1.083 3.651 1.627 5.265 2.325 6.901c.61 1.436 1.104 2.305 1.72 3.036c.432.512.84.835 1.294 1.029a2.03 2.03 0 0 0 1.626.017c1.385-.557 2.565-2.553 3.971-6.719c.378-1.122.691-2.122 1.35-4.32c.911-3.045 1.313-4.251 1.7-5.128a7 7 0 0 1 .211-.447l.057-.098l.038.11c.33.916.663 2.636.971 5.02c.333 2.552.81 7.354.988 9.89c.057.818.12 1.976.117 2.192v.155l-.074-.169c-.235-.534-.779-1.999-1.9-5.102c-.869-2.404-1.484-4.076-1.515-4.113c-.011-.013-.029.014-.043.057c-.574 1.9-.836 2.777-.836 2.81c0 .04.976 2.756 1.686 4.69c.606 1.647 1.152 3.041 1.416 3.618c.349.764.605 1.206.888 1.543c.164.194.242.264.413.365c.376.213.704.16.97.007c.84-.495.985-1.903.66-6.39c-.164-2.229-.523-5.94-.834-8.602c-.494-4.228-1.017-6.645-1.66-7.671c-.254-.408-.601-.7-.938-.793a1.44 1.44 0 0 0-.668.017c-.876.298-1.548 1.546-2.557 4.75c-.136.434-.262.836-.276.892c-.016.059-.038.107-.045.107c-.01 0-.073-.13-.145-.29C15.516 3.2 14.494 1.523 13.542.677c-.278-.247-.729-.52-.995-.604c-.245-.076-.739-.098-.962-.04zm.682 2.15c.726.38 1.918 2.452 3.322 5.778l.44 1.04l-.345 1.099c-.639 2.046-1.05 3.227-1.534 4.382c-.672 1.605-1.316 2.657-1.812 2.958a.73.73 0 0 1-.615.042c-.798-.335-1.798-2.198-2.881-5.375a77 77 0 0 1-.805-2.51l-.135-.442l.346-.837c1.344-3.239 2.541-5.417 3.297-6.008c.273-.213.484-.25.722-.126Z"/></svg>\n\n        <span>#{title_online}</span>\n    </div>';
      Lampa.Component.add("cinema_online", KorinCinemaComponent);
      registerTemplates();
      function addWatchButton(fullCard) {
        if (fullCard.render.find(".lampac--button").length) {
          return;
        }
        var watchButton = $(Lampa.Lang.translate(watchButtonHtml));
        watchButton.on("hover:enter", function () {
          registerTemplates();
          Lampa.Component.add("cinema_online", KorinCinemaComponent);
          var fullHash = Lampa.Utils.hash(fullCard.movie.number_of_seasons ? fullCard.movie.original_name : fullCard.movie.original_title);
          var fullClarification = Lampa.Storage.get("clarification_search", "{}");
          Lampa.Activity.push({
            url: "",
            title: Lampa.Lang.translate("title_online"),
            component: "cinema_online",
            search: fullClarification[fullHash] ? fullClarification[fullHash] : fullCard.movie.title,
            search_one: fullCard.movie.title,
            search_two: fullCard.movie.original_title,
            movie: fullCard.movie,
            page: 1,
            clarification: fullClarification[fullHash] ? true : false
          });
        });
        fullCard.render.after(watchButton);
      }
      Lampa.Listener.follow("full", function (fullEvent) {
        if (fullEvent.type == "complite") {
          addWatchButton({
            render: fullEvent.object.activity.render().find(".view--torrent"),
            movie: fullEvent.data.movie
          });
        }
      });
      try {
        if (Lampa.Activity.active().component == "full") {
          addWatchButton({
            render: Lampa.Activity.active().activity.render().find(".view--torrent"),
            movie: Lampa.Activity.active().card
          });
        }
      } catch (fullButtonError) {}
      if (RESET_ONLINE_CHOICE_ON_NEW_APP && Lampa.Manifest.app_digital >= 177) {
        var legacyBalancers = ["filmix", "filmixtv", "fxapi", "rezka", "pizdatoehd", "getstv", "kinopub", "zetflixdb", "collaps", "hdvb", "kodik", "bamboo", "eneyida", "kinoukr", "uafilm", "uakino", "kinotochka", "remux", "anilibria", "animedia", "animego", "animevost", "animebesst", "alloha", "mirage", "phantom", "animelib", "moonanime", "vibix", "fancdn", "cdnvideohub", "vokino", "hydraflix", "videasy", "vidsrc", "movpi", "vidlink", "smashystream", "autoembed", "pidtor", "videoseed", "iptvonline", "veoveo", "kinoflix", "leproduction", "vkmovie", "videoseed", "veoveo", "kinogo", "kinobase", "fancdn", "asiage", "geosaitebi", "mikai", "dreamerscast"];
        legacyBalancers.forEach(function (legacyBalanser) {
          Lampa.Storage.sync("online_choice_" + legacyBalanser, "object_object");
        });
        Lampa.Storage.sync("online_watched_last", "object_object");
      }
    }
    if (!window.lampac_plugin) {
      initPlugin();
    }
  })();
})();