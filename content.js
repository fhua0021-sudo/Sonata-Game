window.SONATA_CONTENT = {
  "title": "琴",
  "subtitle": "仪式的和弦",
  "keyClueGoal": 5,
  "prologue": {
    "term": "秋季学期 · 独立研究项目审批",
    "sender": "音乐史系研究项目指导办公室",
    "subject": "关于“琴”相关音乐史研究申请的审批意见",
    "body": "你提交的“琴”相关音乐史独立研究申请已完成审阅。经确认，该选题具备明确的史料研究价值，现同意列入本学期个人研究项目。\n本次调查应以现存文献、演出记录及战后整理档案为依据，并分别记录资料来源、形成年代及相互矛盾之处。鉴于相关史料存在明显断层，在证据能够相互印证以前，请勿直接采用后世流传的结论。\n中央档案馆尚保存部分战前馆藏目录，阅览申请已代为提交。请以该馆作为首个调查地点；完成初步核对后，再依据所得线索扩展查阅范围。随函附上目前流传最广的“琴”之传说，供你作为首项待核说法。",
    "signature": "导师办公室",
    "firstLocation": "archive",
    "rumor": "自问世以来，这首协奏曲带给演奏者的，便只有无尽的灾厄。"
  },
  "locations": {
    "archive": {
      "name": "中央档案馆",
      "requiredKeyClues": 0,
      "scenes": [
        {
          "id": "archive-room",
          "title": "封存目录室",
          "artwork": "",
          "placeholderTone": "archive",
          "hotspots": [
            {
              "id": "archive-ledger",
              "x": 31,
              "y": 39,
              "size": 7,
              "kind": "key",
              "title": "被涂改的目录",
              "text": "旧分类为“典礼与赐礼演奏”。同页所附的典礼实录记载，一位乐师奏毕《黑暗协奏曲》，原已失聪的左耳当场复听，实录称之为“曲终所赐”。乐师与两位见证人均已署名。",
              "artwork": "",
              "fullText": "占位完整正文：在这里详细描写目录的纸张、涂改痕迹、原始分类与主角的判断。调查簿中只显示上方的简短摘要；点击“阅读完整记录”后，玩家会在独立纸页中看到这段正文与配图。"
            },
            {
              "id": "archive-letter",
              "x": 67,
              "y": 55,
              "size": 6,
              "kind": "optional",
              "title": "没有寄出的便笺",
              "text": "一张夹在书页中的私人便笺。它没有改变历史，却记录了当时某个人的迟疑。",
              "artwork": "",
              "fullText": "占位完整正文：可以在这里放入便笺的全文、发现过程，或与画稿相配的一段短篇故事。"
            }
          ]
        },
        {
          "id": "archive-reading",
          "title": "旧报刊阅览室",
          "artwork": "",
          "placeholderTone": "archive",
          "hotspots": [
            {
              "id": "archive-review",
              "x": 60.4,
              "y": 44.8,
              "size": 6,
              "kind": "optional",
              "title": "一则旧评论",
              "text": "开战前三年的《剧院周报》刊有听众来信。撰稿人记下了当晚的公开演出，还引述乐师口中的“赐予”，但未能亲见那份恩赐。",
              "artwork": "",
              "fullText": "占位完整正文：在这里填写评论原文、报刊背景，以及主角从中整理出的疑点。"
            }
          ]
        }
      ],
      "mapX": 38,
      "mapY": 38,
      "mapRevealRadius": 18
    },
    "theatre": {
      "name": "旧歌剧院",
      "requiredKeyClues": 1,
      "scenes": [
        {
          "id": "theatre-backstage",
          "title": "废弃的后台",
          "artwork": "",
          "placeholderTone": "theatre",
          "hotspots": [
            {
              "id": "theatre-program",
              "x": 56,
              "y": 34,
              "size": 7,
              "kind": "key",
              "title": "战前演出单",
              "text": "开战前三年，秋季公演第三场。《黑暗协奏曲》旁注“乐师自请加演”。背面贴有次日的票房结算及舞台监督签字，注明加演如期奏毕。馆藏戳另记，战后始转入禁演档。",
              "artwork": "",
              "fullText": "占位完整正文：在这里写出演出单上的节目、日期、演奏者，以及它为何能反驳后世传闻。"
            },
            {
              "id": "theatre-score",
              "x": 27,
              "y": 68,
              "size": 7,
              "kind": "key",
              "title": "烧焦的排练记录",
              "text": "战前末次合练。乐长在排练簿上注明，已与原谱逐章校过，甲七号演奏本共四章。第三章独占第九至十二叶，第四章自第十三叶起。末页留有剧院的藏印。",
              "artwork": "",
              "fullText": "占位完整正文：在这里详细呈现烧焦记录中仍可辨认的文字，以及抄本转移所留下的新疑问。"
            }
          ]
        }
      ],
      "mapX": 66.4,
      "mapY": 67.8,
      "mapRevealRadius": 18
    },
    "cemetery": {
      "name": "主战场墓地",
      "requiredKeyClues": 3,
      "mapX": 58,
      "mapY": 45,
      "mapRevealRadius": 17,
      "scenes": [
        {
          "id": "cemetery-edge",
          "title": "河谷墓园",
          "artwork": "",
          "placeholderTone": "cemetery",
          "hotspots": [
            {
              "id": "cemetery-route",
              "x": 43,
              "y": 52,
              "size": 7,
              "kind": "key",
              "title": "被改写的转移记录",
              "text": "战时撤运清册中，甲七号改编为雪岭乙二号。炮火打散了装谱的木箱，转运途中又受潮。交接栏记着“中间数叶散失，余页送隐修院”，未及清点叶码。",
              "artwork": "",
              "fullText": "占位完整正文：在这里放入墓地线索的配图与完整故事。"
            },
            {
              "id": "cemetery-name",
              "x": 69,
              "y": 36,
              "size": 6,
              "kind": "optional",
              "title": "无名墓碑",
              "text": "占位摘要：在此填写墓园中的补充发现。",
              "artwork": "",
              "fullText": "占位完整正文：这条补充记录不会阻碍主线，可用来承载人物片段。"
            }
          ]
        }
      ]
    },
    "refuge": {
      "name": "西南雪岭 · 废弃隐修院",
      "requiredKeyClues": 3,
      "mapX": 49,
      "mapY": 77,
      "mapRevealRadius": 15,
      "scenes": [
        {
          "id": "refuge-ruins",
          "title": "雪线上的隐修院",
          "artwork": "",
          "placeholderTone": "refuge",
          "hotspots": [
            {
              "id": "refuge-cache",
              "x": 55,
              "y": 43,
              "size": 7,
              "kind": "key",
              "title": "藏在墙后的残存记录",
              "text": "战后首批传抄底册注明，通行本据雪岭乙二号照录。核对留存的抄样，第八叶后紧接第十三叶，装订线内仍可辨原叶码。此本已分送各地乐坊。",
              "artwork": "",
              "fullText": "占位完整正文：在这里放入逃亡路线、藏匿过程或曲谱残页相关的完整内容。"
            },
            {
              "id": "refuge-room",
              "x": 29,
              "y": 64,
              "size": 6,
              "kind": "optional",
              "title": "被使用过的房间",
              "text": "屋内还留着几只晾纸的木架。架旁压着一张署有“雪岭乙二号”的旧封条，背面渗开了大片水痕。",
              "artwork": "",
              "fullText": "占位完整正文：可用于人物生活痕迹或画稿片段。"
            }
          ]
        }
      ]
    },
    "location-1788932749812": {
      "name": "无名酒馆",
      "requiredKeyClues": 5,
      "mapX": 70.6,
      "mapY": 27.9,
      "mapRevealRadius": 18,
      "scenes": [
        {
          "id": "location-1788932749812-scene-1",
          "title": "新场景",
          "artwork": "",
          "placeholderTone": "archive",
          "hotspots": [
            {
              "id": "location-1788932749812-1788932956924",
              "x": 62.1,
              "y": 56.6,
              "size": 7,
              "kind": "optional",
              "title": "新调查点",
              "text": "在此填写调查簿中的简短摘要。",
              "artwork": "",
              "fullText": "在此填写点开后的完整正文。"
            }
          ]
        }
      ]
    },
    "nameless-island": {
      "name": "无名岛",
      "unlockType": "anonymousMail",
      "requiredKeyClues": 0,
      "mapX": 82,
      "mapY": 86,
      "mapRevealRadius": 12,
      "scenes": [
        {
          "id": "nameless-island-shore",
          "title": "无名岛海岸",
          "artwork": "",
          "placeholderTone": "archive",
          "hotspots": [
            {
              "id": "nameless-island-trace",
              "x": 54,
              "y": 48,
              "size": 7,
              "kind": "final",
              "title": "岛上的遗留痕迹",
              "text": "占位摘要：在此填写匿名来信最终指向的发现。",
              "artwork": "",
              "fullText": "占位完整正文：这里可作为本阶段最后的彩蛋或通往未来篇的接口。"
            }
          ]
        }
      ]
    }
  },
  "rumorModules": [
    {
      "id": "origin",
      "title": "第一则 · 唯有灾厄",
      "rumor": "自问世以来，这首协奏曲带给演奏者的，便只有无尽的灾厄。",
      "correction": "典礼实录留下了一次有见证的恩赐。只此一例，就足以否定“只有灾厄”的说法。其他演奏的结果仍待考察。",
      "requiredKeyClues": 1,
      "evidenceIds": [
        "archive-ledger"
      ],
      "legendExcerpt": "自问世以来，这首协奏曲带给演奏者的，便只有无尽的灾厄。",
      "supportIds": [
        "archive-review"
      ],
      "choices": [
        "档案中的赐礼只指典礼的酬金，没有乐师因演奏而受益。",
        "有乐师奏毕此曲后得到过恩赐，灾厄并非唯一的结果。",
        "每一位奏完此曲的乐师，都能得到同样的恩赐。"
      ],
      "answer": 1
    },
    {
      "id": "reputation",
      "title": "第二则 · 自古遭禁",
      "rumor": "早在战火燃起之前，这首曲子便已遭到全面禁演，无人敢于公开演奏。",
      "correction": "票房结算与舞台签字彼此印证。战前有人自请登台，此曲也确实公开奏过。禁演的归档时间在战后。",
      "requiredKeyClues": 2,
      "evidenceIds": [
        "theatre-program"
      ],
      "legendExcerpt": "早在战火燃起之前，这首曲子便已遭到全面禁演，无人敢于公开演奏。",
      "supportIds": [
        "archive-review"
      ],
      "choices": [
        "战前曾有乐师主动公开演奏，禁演是在战后才见于记录的。",
        "剧院虽卖出了票，曲目却在开演前遭禁，未曾奏响。",
        "当时仅限闭门排练，公演的是同晚的其他曲目。"
      ],
      "answer": 0
    },
    {
      "id": "rupture",
      "title": "第三则 · 原谱无缺",
      "rumor": "如今流传于世的曲谱，仍完整保留着它最初的模样。",
      "correction": "甲七号转存后改为乙二号。清册所记的散失，与传抄底册缺少的第九至十二叶相合。那正是原谱第三章所在。",
      "requiredKeyClues": 5,
      "evidenceIds": [
        "theatre-score",
        "cemetery-route",
        "refuge-cache"
      ],
      "legendExcerpt": "如今流传于世的曲谱，仍完整保留着它最初的模样。",
      "supportIds": [
        "refuge-room"
      ],
      "choices": [
        "战后底本另有来源，不能将其与剧院旧藏相联系。",
        "叶码的跳跃源于重新编号，战后的抄本仍保有四章。",
        "原谱中有一章在战时转运和保存中散失，战后的通行本沿用了残本。"
      ],
      "answer": 2
    }
  ],
  "history": [
    {
      "title": "乐声繁盛的年代",
      "artwork": "",
      "text": "占位正文：这里将放置根据第一阶段线索复原出的完整故事。正式内容可以在以后替换，不改变页面结构。"
    },
    {
      "title": "记录断裂之时",
      "artwork": "",
      "text": "占位正文：战争造成的文明断层，使后世无法理解曲谱为何从奖赏变成灾厄。"
    },
    {
      "title": "被封存的残谱",
      "artwork": "",
      "text": "占位正文：错误的演奏不断重复，关于它的社会认知最终发生了彻底偏移。"
    }
  ],
  "dream": {
    "initialForm": "black",
    "unlockAtKeyClues": 1,
    "secondFormRequiredKeyClues": 2,
    "whiteArtwork": "",
    "blackArtwork": "",
    "hotspots": {
      "black": [
        {
          "id": "dream-black-gaze",
          "x": 46.2,
          "y": 39.9,
          "requiredKeyClues": 1,
          "title": "停驻的目光",
          "text": "他的目光停在远处。一个微弱的光点，第一次在黑暗中回应。"
        }
      ],
      "white": [
        {
          "id": "dream-white-hand",
          "x": 57,
          "y": 58,
          "requiredKeyClues": 2,
          "title": "伸出的手",
          "text": "光线中，他的手指似乎正指向一段尚未找到的记录。"
        }
      ]
    },
    "lightPoint": {
      "black": {
        "x": 84,
        "y": 84
      },
      "white": {
        "x": 84,
        "y": 84
      }
    },
    "dialogueEnabled": false,
    "dialogue": [],
    "encounters": {
      "black": "",
      "white": ""
    }
  },
  "credits": {
    "planning": [
      "在此填写姓名"
    ],
    "artists": [
      "在此填写姓名"
    ],
    "writers": [
      "在此填写姓名"
    ],
    "music": [
      "SonoDrift"
    ],
    "thanks": [
      "ChatGPT（Codex）：网站协助",
      "Mapgen4：地图生成",
      "《全职猎人》：角色初始灵感"
    ]
  },
  "schemaVersion": 7,
  "legend": {
    "eyebrow": "A LEGEND PASSED DOWN",
    "title": "关于“琴”的传说",
    "artwork": "",
    "alt": "关于琴的传说形象",
    "correctedArtwork": "",
    "correctedAlt": "完成勘误后显现的真相图像",
    "artworkDisplay": {
      "fit": "contain",
      "x": 50,
      "y": 50
    },
    "correctedArtworkDisplay": {
      "fit": "contain",
      "x": 50,
      "y": 50
    },
    "body": "传说中，《黑暗协奏曲》是魔王所作。\n自问世以来，这首协奏曲带给演奏者的，便只有无尽的灾厄。\n\n有关灾难的记载各不相同。有人说，乐曲中藏着某种无法看见的存在；它没有形体，只在协奏曲响起时出现。\n没有人知道它究竟是什么，也没有人能够听完乐曲后说出答案。\n\n早在战火燃起之前，这首曲子便已遭到全面禁演，无人敢于公开演奏。\n那场战争摧毁了大片土地，也毁去了大部分与曲谱有关的记录。少数地方还流传着一则怪谈，竟说连战火也是这首曲子引来的。\n\n战争结束后，《黑暗协奏曲》被列为禁曲，各地开始搜缴并销毁它的抄本。\n然而直到今天，仍有部分乐师受它蛊惑，私下誊抄并传递曲谱。如今流传于世的曲谱，仍完整保留着它最初的模样。",
    "note": "这只是流传下来的说法。你的调查将从核对它开始。",
    "action": "记下传说，开始调查"
  },
  "map": {
    "artwork": "assets/weilan-mapgen4-187.webp",
    "alt": "维兰帝国及东南神秘岛调查地图",
    "shroudOpacity": 0.62,
    "defaultRevealRadius": 18
  },
  "comics": {
    "title": "图像残页",
    "pages": [
      {
        "id": "comic-1",
        "title": "残页一",
        "artwork": "",
        "caption": "占位说明：第一次更正传言后复原。",
        "unlock": {
          "type": "rumor",
          "id": "origin"
        }
      },
      {
        "id": "comic-2",
        "title": "残页二",
        "artwork": "",
        "caption": "占位说明：完成旧歌剧院调查后复原。",
        "unlock": {
          "type": "location",
          "id": "theatre"
        }
      },
      {
        "id": "comic-3",
        "title": "残页三",
        "artwork": "",
        "caption": "占位说明：取得第一条梦境线索后复原。",
        "unlock": {
          "type": "dream",
          "id": "dream-black-gaze"
        }
      },
      {
        "id": "comic-4",
        "title": "残页四",
        "artwork": "",
        "caption": "占位说明：完成主战场墓地调查后复原。",
        "unlock": {
          "type": "location",
          "id": "cemetery"
        }
      },
      {
        "id": "comic-5",
        "title": "残页五",
        "artwork": "",
        "caption": "占位说明：最后一则传言完成勘误后复原。",
        "unlock": {
          "type": "rumor",
          "id": "rupture"
        }
      }
    ]
  },
  "correspondence": {
    "mentorFollowup": {
      "term": "秋季学期 · 研究成果回复",
      "sender": "音乐史系研究项目指导办公室",
      "subject": "关于《黑暗协奏曲》史料复原稿",
      "body": "复原稿收到了。你把亲历者的记述、后人的传闻和自己的推断分开写，这一点我很欣赏。\n我在几处页边留了问号。有些事，暂时写一句“尚待查证”，比急着替它作结更好。\n这段时间辛苦了。也给自己留一点听音乐的时间吧。",
      "signature": "导师办公室"
    },
    "anonymous": {
      "term": "来历不明 · 无法核验寄件信息",
      "sender": "匿名",
      "subject": "关于你正在查找的那份曲谱",
      "body": "你查到的记录，只到陆地为止。\n若还想知道那份曲谱在战争之后去了哪里，去东南外海的无名岛。那里没有正式航线，旧港口的船夫也不会主动提起它。\n不要向学院申请，也不要把这封信列入档案。岛上的人并不欢迎研究者——尤其是询问那首曲子的人。",
      "signature": "未署名"
    }
  },
  "rewards": {
    "title": "卷末藏页",
    "note": "",
    "items": []
  },
  "guidance": {
    "mail": [
      "查阅研究审批",
      "先确认研究的范围。",
      "办公室的回函随附了一份传说。",
      "留意哪些说法仍缺少见证。"
    ],
    "mark": [
      "重读传说",
      "这项判断在传说里有出处吗？",
      "再读一遍有关这段往事的说法。",
      "留意那些把一种可能说成定论的句子。"
    ],
    "origin": [
      "核查早期的演奏记载",
      "乐师在曲终之后有怎样的遭遇？",
      "留心早年编目的手迹与附注。",
      "分类可以改动，亲历者签下的记录该如何看待？"
    ],
    "reputation": [
      "追查战前的演出",
      "战火燃起以前，人们如何对待这首曲子？",
      "不妨把当年的舞台和观众放在一起考察。",
      "预告只写下打算，演出散场后还会留下什么？"
    ],
    "rupture": [
      "比对流传的版本",
      "从战前到战后，乐师手中的曲谱经历了什么？",
      "追踪藏本在不同保管者手中留下的痕迹。",
      "把旧编号、新编号和叶码连在一起读一遍。"
    ],
    "evidence": [
      "整理手头的资料",
      "现有记录足以继续核对这项说法。",
      "试着将亲历记录和旁人的转述分开。",
      "留下能验证这句话的材料，看看是否夹入了别的问题。"
    ],
    "reasoning": [
      "写下阶段判断",
      "记录已经核过，哪些判断有据可依？",
      "把每种解释与原始摘录逐一比对。",
      "一份记录能推翻绝对的说法，却未必能证明另一种绝对。"
    ],
    "black": [
      "暂搁研究笔记",
      "醒着时的记录似乎还缺少一点什么。",
      "不妨先放下桌上的纸页。",
      "休息片刻，留意第一次传来的乐声。"
    ],
    "white": [
      "重温梦里的旋律",
      "那段旋律似乎还没有结束。",
      "有些细节在不同的光线下才能看清。",
      "再休息一次，看看同一段梦境的变化。"
    ],
    "comic": [
      "连读复原的图像",
      "零散的画面终于可以首尾相接。",
      "再看看刊物的另一面和那些图像残页。",
      "沿着页序连续读到卷末，再翻阅复原稿。"
    ],
    "history": [
      "校阅历史复原稿",
      "线索已经连成一段历史。",
      "完整的复原稿就在图像之后。",
      "读到稿末再将成果寄出。"
    ],
    "anonymous": [
      "查阅新到的信件",
      "资料匣中多了一封没有署名的信。",
      "看看那封来历不明的邮件。",
      "留意寄信人提到的方位。"
    ],
    "island": [
      "前往无名岛",
      "陆地上的记录已经到了尽头。",
      "再看看地图的东南方。",
      "沿着海岸寻找最后留下的痕迹。"
    ],
    "end": [
      "整理终章记录",
      "最后的发现已收入调查簿。",
      "本阶段可以结卷了。",
      "在地图或终章记录中结束调查。"
    ],
    "free": [
      "本阶段调查已完成",
      "卷宗仍为你留着。",
      "可以重读往来信件和已归档的资料。",
      "调查簿里的收藏页记着还有哪些地方值得一看。"
    ]
  },
  "feedback": {
    "missing": "这些记录还不足以支持判断，试着再找一处能相互印证的记载。",
    "irrelevant": "有记录与这条传言无关。请再核对所选材料的出处与内容。",
    "wrong": "这项推断与记录并不相符。证据已保留，可以再想一想。"
  }
};
